type AdminPaginationProps = {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
};

export function AdminPagination({ page, totalPages, onChange }: AdminPaginationProps) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-[#edf0eb] pt-4">
      <span className="text-xs text-[#75837b]">
        Halaman {page} dari {totalPages}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="rounded-lg border border-[#dce3db] px-3 py-1.5 text-xs font-bold disabled:opacity-40"
        >
          Sebelumnya
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          className="rounded-lg border border-[#dce3db] px-3 py-1.5 text-xs font-bold disabled:opacity-40"
        >
          Berikutnya
        </button>
      </div>
    </div>
  );
}
