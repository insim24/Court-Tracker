// Shared by the Case Files server actions and the browser upload UI.
export const MAX_CASE_FILE_BYTES = 25 * 1024 * 1024; // matches the bucket limit

export type CaseFileRow = {
  id: string;
  case_id: string;
  file_name: string;
  size_bytes: number | null;
  uploaded_at: string;
};
