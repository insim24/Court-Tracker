// A cause list entry as the client-side cause list components need it:
// plain, serialisable data with the "is this mine?" checks already done.
export type ListedCase = {
  id: string;
  bench: string;
  courtNo: number | null;
  serialNo: number | null;
  caseNo: string;
  // Tracked case title when it's one of yours, else "Applicant vs Respondent".
  title: string;
  judge: string | null;
  category: string | null;
  tags: string[];
  advocate: string | null; // the advocate named on the list
  isPaperless: boolean;
  withAbove: boolean;
  tracked: boolean;
  watchedAdvocate: string | null; // which watched advocate matched, if any
};

// The bits of my listed cases the live display board needs.
export type BoardCase = {
  bench: string;
  courtNo: number | null;
  serialNo: number | null;
  caseNo: string;
  title: string;
};
