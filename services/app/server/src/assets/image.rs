//! Re-encodes every uploaded image before it is stored. Decoding the pixels
//! and writing a fresh file drops whatever else the upload carried: location
//! and camera metadata, embedded previews and data appended to make the file
//! pass as something else. Browsers shrink images before sending them, but
//! the server cannot rely on that, so it bounds the size here as well.

use image::{
    DynamicImage, ImageDecoder, ImageEncoder, ImageReader, Limits,
    codecs::{
        jpeg::JpegEncoder,
        png::{CompressionType, FilterType, PngEncoder},
    },
    imageops::FilterType as ResizeFilter,
};
use std::io::Cursor;
use tokio::{
    sync::{Semaphore, SemaphorePermit},
    task::JoinError,
};

/// The longest side a stored image may have; larger images are scaled down.
/// It matches what the browser prepares, so its images pass unscaled.
pub const MAX_DIMENSION: u32 = 2048;
/// Bounds what decoding may allocate, so a small file that claims huge
/// dimensions is refused before its pixels are inflated.
const MAX_DECODED_DIMENSION: u32 = 12_000;
const MAX_DECODE_ALLOC_BYTES: u64 = 256 * 1024 * 1024;
/// What a phone's 50-megapixel camera takes. Decoders also keep buffers they
/// do not count against `MAX_DECODE_ALLOC_BYTES`: a progressive JPEG takes
/// about 11 bytes per pixel, almost four times its decoded size.
const MAX_DECODED_PIXELS: u64 = 50_000_000;
const JPEG_QUALITY: u8 = 85;
/// One decode may take more than half a gigabyte and the pool of blocking
/// threads is far larger than that budget allows, so decoding waits for one
/// of a few slots instead of adding up until memory runs out.
const MAX_CONCURRENT_DECODES: usize = 2;
static DECODE_SLOTS: Semaphore = Semaphore::const_new(MAX_CONCURRENT_DECODES);

/// Waits until the server has memory for one more upload to be decoded. The
/// slot is held until it is dropped.
pub async fn decode_slot() -> Option<SemaphorePermit<'static>> {
    // The semaphore is never closed, so the slot is always granted.
    DECODE_SLOTS.acquire().await.ok()
}

/// Runs CPU- and memory-heavy image work off the async executor, a few
/// at a time across the whole server.
pub async fn run_image_work<T: Send + 'static>(
    work: impl FnOnce() -> T + Send + 'static,
) -> Result<T, JoinError> {
    let slot = decode_slot().await;
    // The work goes on when the request that waits for it is dropped, so it
    // holds the slot itself.
    tokio::task::spawn_blocking(move || {
        let _slot = slot;
        work()
    })
    .await
}

/// How a stored image is encoded: photos as JPEG, images with transparency
/// as PNG, which keeps it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ImageEncoding {
    Jpeg,
    Png,
}

impl ImageEncoding {
    pub const fn extension(self) -> &'static str {
        match self {
            Self::Jpeg => "jpg",
            Self::Png => "png",
        }
    }

    pub const fn mime_type(self) -> &'static str {
        match self {
            Self::Jpeg => "image/jpeg",
            Self::Png => "image/png",
        }
    }
}

/// Clockwise quarter-turn rotation applied to straighten a sideways photo.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Rotation {
    Deg90 = 90,
    Deg180 = 180,
    Deg270 = 270,
}

impl Rotation {
    pub const fn degrees(self) -> i16 {
        self as i16
    }

    pub fn from_degrees(degrees: i16) -> Option<Self> {
        match degrees {
            90 => Some(Self::Deg90),
            180 => Some(Self::Deg180),
            270 => Some(Self::Deg270),
            _ => None,
        }
    }

    /// `self` followed by `next`, or `None` once they add up to a full turn.
    pub fn then(self, next: Self) -> Option<Self> {
        Self::from_degrees((self.degrees() + next.degrees()) % 360)
    }

    /// The clockwise rotation that returns an image to its original orientation.
    pub const fn inverse(self) -> Self {
        match self {
            Self::Deg90 => Self::Deg270,
            Self::Deg180 => Self::Deg180,
            Self::Deg270 => Self::Deg90,
        }
    }
}

/// An image the server encoded itself, ready to be stored.
#[derive(Debug)]
pub struct NormalizedImage {
    pub bytes: Vec<u8>,
    pub encoding: ImageEncoding,
    pub width: u32,
    pub height: u32,
}

/// Decodes a JPEG, PNG, WebP or GIF (its first frame), scales it down to
/// [`MAX_DIMENSION`], turns it upright as its metadata says and encodes it
/// anew. `None` if the content is no image of these formats, is broken or
/// would take too much memory. CPU-bound, so callers run this off the async
/// executor.
pub fn normalize(bytes: &[u8]) -> Option<NormalizedImage> {
    let mut decoder = open_decoder(bytes)?;
    let orientation = decoder.orientation().ok()?;
    let mut image = DynamicImage::from_decoder(decoder).ok()?;

    if image.width() > MAX_DIMENSION || image.height() > MAX_DIMENSION {
        image = image.resize(MAX_DIMENSION, MAX_DIMENSION, ResizeFilter::Lanczos3);
    }
    // Turning copies the image, which costs far less once it is small.
    image.apply_orientation(orientation);

    encode(&image)
}

/// Rotates an already-normalized image clockwise by `rotation` and re-encodes it.
/// CPU-bound, so callers run this off the async executor.
pub fn rotate(bytes: &[u8], rotation: Rotation) -> Option<NormalizedImage> {
    let image = DynamicImage::from_decoder(open_decoder(bytes)?).ok()?;
    let rotated = match rotation {
        Rotation::Deg90 => image.rotate90(),
        Rotation::Deg180 => image.rotate180(),
        Rotation::Deg270 => image.rotate270(),
    };
    encode(&rotated)
}

/// Reads the header of an image and refuses one whose pixels would take more
/// memory than a decode may, before any of them is decoded.
fn open_decoder(bytes: &[u8]) -> Option<impl ImageDecoder> {
    let mut reader = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .ok()?;
    reader.limits(decode_limits());
    let mut decoder = reader.into_decoder().ok()?;

    let (width, height) = decoder.dimensions();
    if u64::from(width) * u64::from(height) > MAX_DECODED_PIXELS {
        return None;
    }

    // Unlike `ImageReader::decode`, `into_decoder` leaves the buffer the
    // pixels are decoded into out of the limits.
    let mut limits = decode_limits();
    limits.reserve(decoder.total_bytes()).ok()?;
    decoder.set_limits(limits).ok()?;

    Some(decoder)
}

fn decode_limits() -> Limits {
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_DECODED_DIMENSION);
    limits.max_image_height = Some(MAX_DECODED_DIMENSION);
    limits.max_alloc = Some(MAX_DECODE_ALLOC_BYTES);
    limits
}

fn encode(image: &DynamicImage) -> Option<NormalizedImage> {
    let (width, height) = (image.width(), image.height());
    let mut bytes = Vec::new();

    let encoding = if has_transparency(image) {
        let rgba = image.to_rgba8();
        PngEncoder::new_with_quality(&mut bytes, CompressionType::Best, FilterType::Adaptive)
            .write_image(&rgba, width, height, image::ExtendedColorType::Rgba8)
            .ok()?;
        ImageEncoding::Png
    } else {
        let rgb = image.to_rgb8();
        JpegEncoder::new_with_quality(&mut bytes, JPEG_QUALITY)
            .write_image(&rgb, width, height, image::ExtendedColorType::Rgb8)
            .ok()?;
        ImageEncoding::Jpeg
    };

    Some(NormalizedImage {
        bytes,
        encoding,
        width,
        height,
    })
}

/// Whether any pixel is see-through; an alpha channel alone is common in
/// screenshots that are fully opaque, which compress far better as JPEG.
fn has_transparency(image: &DynamicImage) -> bool {
    image.color().has_alpha() && image.to_rgba8().pixels().any(|pixel| pixel[3] < u8::MAX)
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageFormat, Rgba, RgbaImage};

    #[test]
    fn turns_add_up_to_what_a_revert_undoes() {
        assert_eq!(
            Rotation::Deg90.then(Rotation::Deg90),
            Some(Rotation::Deg180)
        );
        assert_eq!(
            Rotation::Deg270.then(Rotation::Deg180),
            Some(Rotation::Deg90)
        );
        assert_eq!(Rotation::Deg90.then(Rotation::Deg270), None);
    }

    fn encoded(image: RgbaImage, format: ImageFormat) -> Vec<u8> {
        let mut bytes = Cursor::new(Vec::new());
        DynamicImage::ImageRgba8(image)
            .write_to(&mut bytes, format)
            .unwrap();
        bytes.into_inner()
    }

    fn opaque(width: u32, height: u32) -> RgbaImage {
        RgbaImage::from_pixel(width, height, Rgba([200, 30, 30, 255]))
    }

    #[test]
    fn opaque_images_become_jpegs() {
        let image = normalize(&encoded(opaque(40, 30), ImageFormat::Png)).unwrap();

        assert_eq!(image.encoding, ImageEncoding::Jpeg);
        assert_eq!((image.width, image.height), (40, 30));
        assert!(image.bytes.starts_with(b"\xFF\xD8\xFF"));
    }

    #[test]
    fn transparency_is_kept_as_png() {
        let mut picture = opaque(10, 10);
        picture.put_pixel(0, 0, Rgba([0, 0, 0, 0]));
        let image = normalize(&encoded(picture, ImageFormat::Png)).unwrap();

        assert_eq!(image.encoding, ImageEncoding::Png);
    }

    #[test]
    fn large_images_are_scaled_down_to_their_longest_side() {
        let image = normalize(&encoded(opaque(4096, 1024), ImageFormat::Png)).unwrap();

        assert_eq!((image.width, image.height), (MAX_DIMENSION, 512));
    }

    #[test]
    fn data_appended_to_an_image_is_dropped() {
        let mut bytes = encoded(opaque(8, 8), ImageFormat::Jpeg);
        bytes.extend_from_slice(b"<script>alert(1)</script>");

        let image = normalize(&bytes).unwrap();
        assert!(!image.bytes.windows(8).any(|window| window == b"<script>"));
    }

    #[test]
    fn gifs_keep_their_first_frame() {
        let image = normalize(&encoded(opaque(12, 6), ImageFormat::Gif)).unwrap();

        assert_eq!((image.width, image.height), (12, 6));
    }

    #[test]
    fn dimensions_beyond_the_decode_limit_are_refused() {
        let wide = opaque(MAX_DECODED_DIMENSION + 1, 1);
        assert!(normalize(&encoded(wide, ImageFormat::Png)).is_none());
    }

    /// A PNG that ends where its pixels would begin, which is all a decoder
    /// reads before it allocates memory for them.
    fn png_header(side: u32, bit_depth: u8, color_type: u8) -> Vec<u8> {
        let mut bytes = b"\x89PNG\r\n\x1a\n".to_vec();
        let mut header = b"IHDR".to_vec();
        header.extend(side.to_be_bytes());
        header.extend(side.to_be_bytes());
        header.extend([bit_depth, color_type, 0, 0, 0]);
        for chunk in [header, b"IDAT".to_vec()] {
            bytes.extend((chunk.len() as u32 - 4).to_be_bytes());
            bytes.extend(&chunk);
            bytes.extend(crc32fast::hash(&chunk).to_be_bytes());
        }
        bytes
    }

    const GRAY: u8 = 0;
    const RGBA: u8 = 6;

    #[test]
    fn photos_of_a_50_megapixel_camera_are_decoded() {
        assert!(open_decoder(&png_header(7_000, 8, RGBA)).is_some());
    }

    #[test]
    fn more_pixels_than_the_limit_are_refused_before_decoding() {
        assert!(open_decoder(&png_header(7_100, 8, GRAY)).is_none());
    }

    #[test]
    fn deep_pixels_that_take_too_much_memory_are_refused_before_decoding() {
        assert!(open_decoder(&png_header(5_700, 16, RGBA)).is_some());
        assert!(open_decoder(&png_header(6_000, 16, RGBA)).is_none());
    }

    #[test]
    fn broken_or_foreign_content_is_refused() {
        let png = encoded(opaque(8, 8), ImageFormat::Png);
        assert!(normalize(&png[..png.len() / 2]).is_none());
        assert!(normalize(b"%PDF-1.7\n").is_none());
        assert!(normalize(b"<svg xmlns=\"http://www.w3.org/2000/svg\"/>").is_none());
    }

    #[test]
    fn rotating_and_inverting_restores_dimensions() {
        let original = normalize(&encoded(opaque(40, 20), ImageFormat::Png)).unwrap();
        let turned = rotate(&original.bytes, Rotation::Deg90).unwrap();
        assert_eq!((turned.width, turned.height), (20, 40));

        let reverted = rotate(&turned.bytes, Rotation::Deg90.inverse()).unwrap();
        assert_eq!((reverted.width, reverted.height), (40, 20));
    }
}
