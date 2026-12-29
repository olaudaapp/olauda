import api, { unwrap } from './client';
import type {
  AttachmentDto,
  AvatarUploadDto,
  FileDraftUploadDto,
  FileDraftKind,
  FileDto,
  ImportedScheduleDto,
  PdfDto,
  UploadDto,
  UploadLimitsDto,
} from './schema';

/**
 * A file the server verified and stored, with the signed URLs to load it
 * from. Its `kind` tells images, PDFs and office documents apart.
 */
export type StoredFile = FileDto;

export type StoredPdf = PdfDto;

/** A file that is not attached yet; its `id` attaches it to a task. */
export type Upload = UploadDto;

export type Attachment = AttachmentDto;

/** A picture that is not set yet; its `id` sets it. */
export type AvatarUpload = AvatarUploadDto;

export type UploadLimits = UploadLimitsDto;

export type FileDraftUpload = FileDraftUploadDto;

/** Sends the file as the multipart form every upload endpoint reads. */
function fileForm({ file }: { file: Blob }, name?: string): FormData {
  const form = new FormData();
  form.append('file', file, name);
  return form;
}

/** Uploads a file for a task of the group; attach it by its `id` afterwards. */
export function uploadTaskFile(groupId: string, file: File): Promise<Upload> {
  return unwrap(
    api.POST('/groups/{group_id}/items/uploads', {
      params: { path: { group_id: groupId } },
      body: { file },
      bodySerializer: (body) => fileForm(body, file.name),
    }),
  );
}

/**
 * Uploads a selection of files for a task or note of the group and has the
 * server draft it from them; attach the returned files by their `id`.
 */
export function uploadFilesForDraft(
  groupId: string,
  files: File[],
  today: string,
  kind: FileDraftKind,
): Promise<FileDraftUpload> {
  return unwrap(
    api.POST('/groups/{group_id}/uploads/draft', {
      params: { path: { group_id: groupId } },
      body: { file: files, today, kind },
      bodySerializer: (body) => {
        const form = new FormData();
        files.forEach((file) => form.append('file', file, file.name));
        form.append('today', body.today);
        form.append('kind', body.kind);
        return form;
      },
    }),
  );
}

/**
 * Uploads a picture for `groupId`, whose settings decide whether it is
 * screened, or for a group that is still being created.
 */
export function uploadGroupAvatar(
  image: Blob,
  groupId?: string,
): Promise<AvatarUpload> {
  if (groupId) {
    return unwrap(
      api.POST('/groups/{group_id}/uploads/avatar', {
        params: { path: { group_id: groupId } },
        body: { file: image },
        bodySerializer: (body) => fileForm(body, 'avatar'),
      }),
    );
  }
  return unwrap(
    api.POST('/uploads/group-avatar', {
      body: { file: image },
      bodySerializer: (body) => fileForm(body, 'avatar'),
    }),
  );
}

/** Uploads a picture for the signed-in user. */
export function uploadUserAvatar(image: Blob): Promise<AvatarUpload> {
  return unwrap(
    api.POST('/uploads/user-avatar', {
      body: { file: image },
      bodySerializer: (body) => fileForm(body, 'avatar'),
    }),
  );
}

/** Reverts automatic rotation applied to an uploaded image. */
export function revertUploadRotation(
  groupId: string,
  uploadId: string,
): Promise<Upload> {
  return unwrap(
    api.POST('/groups/{group_id}/items/uploads/{id}/revert-rotation', {
      params: { path: { group_id: groupId, id: uploadId } },
    }),
  );
}

/** Extracts weekly timetable lessons from a photo or screenshot of a schedule. */
export function importScheduleFromImage(
  groupId: string,
  image: Blob,
  name = 'timetable',
  /** Whose times fill in what the image does not show; today's by default. */
  timetableId?: string,
): Promise<ImportedScheduleDto> {
  return unwrap(
    api.POST('/groups/{group_id}/admin/schedule/import-image', {
      params: {
        path: { group_id: groupId },
        query: { timetable_id: timetableId },
      },
      body: { file: image },
      bodySerializer: (body) => fileForm(body, name),
    }),
  );
}
