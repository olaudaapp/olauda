//! The server's memory as Linux reports it in `/proc/meminfo`. Docker does not
//! namespace that file, so inside the container it reports the host's memory.

use std::io;

const MEMINFO_PATH: &str = "/proc/meminfo";
const BYTES_PER_KIB: i64 = 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct MemoryUsage {
    pub used_bytes: i64,
    pub total_bytes: i64,
}

pub async fn read() -> io::Result<MemoryUsage> {
    let meminfo = tokio::fs::read_to_string(MEMINFO_PATH).await?;
    parse(&meminfo).ok_or_else(|| {
        io::Error::new(
            io::ErrorKind::InvalidData,
            "MemTotal or MemAvailable is missing from /proc/meminfo",
        )
    })
}

/// Used memory is what `MemTotal` holds beyond `MemAvailable`, which already
/// counts reclaimable caches as free, so a cache never looks like use.
pub fn parse(meminfo: &str) -> Option<MemoryUsage> {
    let total_kib = field_kib(meminfo, "MemTotal").filter(|&kib| kib > 0)?;
    let available_kib = field_kib(meminfo, "MemAvailable")?;
    let used_kib = (total_kib - available_kib).max(0).min(total_kib);

    Some(MemoryUsage {
        used_bytes: used_kib * BYTES_PER_KIB,
        total_bytes: total_kib * BYTES_PER_KIB,
    })
}

/// The number of a line such as `MemTotal:       16388608 kB`.
fn field_kib(meminfo: &str, name: &str) -> Option<i64> {
    meminfo.lines().find_map(|line| {
        let value = line.strip_prefix(name)?.strip_prefix(':')?;
        value.split_whitespace().next()?.parse().ok()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const MEMINFO: &str = "MemTotal:       16388608 kB
MemFree:          502320 kB
MemAvailable:    9876540 kB
Buffers:          210944 kB
";

    #[test]
    fn counts_what_is_not_available_as_used() {
        assert_eq!(
            parse(MEMINFO),
            Some(MemoryUsage {
                used_bytes: (16_388_608 - 9_876_540) * 1024,
                total_bytes: 16_388_608 * 1024,
            })
        );
    }

    #[test]
    fn never_reports_more_used_than_total() {
        let meminfo = "MemTotal: 100 kB\nMemAvailable: 150 kB\n";

        assert_eq!(
            parse(meminfo),
            Some(MemoryUsage {
                used_bytes: 0,
                total_bytes: 100 * 1024,
            })
        );
    }

    #[test]
    fn rejects_a_file_without_the_fields_it_needs() {
        assert_eq!(parse("MemTotal: 100 kB\n"), None);
        assert_eq!(parse("MemTotal: 0 kB\nMemAvailable: 0 kB\n"), None);
    }
}
