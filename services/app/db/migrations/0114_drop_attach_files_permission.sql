-- File attachments now follow the create_items and create_notes permissions.
UPDATE public.groups
   SET permissions = permissions - 'attach_files'
 WHERE permissions ? 'attach_files';
