import api, { unwrap } from './client';
import type {
  AttachmentDto,
  FileDto,
  GroupAvatarUploadDto,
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

export type GroupAvatarUpload = GroupAvatarUploadDto;

export type UploadLimits = UploadLimitsDto;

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

export function uploadGroupAvatar(image: Blob): Promise<GroupAvatarUpload> {
  return unwrap(
    api.POST('/uploads/group-avatar', {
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
): Promise<ImportedScheduleDto> {
  return unwrap(
    api.POST('/groups/{group_id}/admin/schedule/import-image', {
      params: { path: { group_id: groupId } },
      body: { file: image },
      bodySerializer: (body) => fileForm(body, name),
    }),
  );
}
