/**
 * The screen operators see when a consultation fails. Shared by the result page and the
 * manager's read-only viewer (`/visualizar-consulta`), which shows it for failed orders
 * without the "Voltar para consulta" button.
 */
export function ConsultationErrorCard({
  message,
  onBack,
}: {
  message: string;
  onBack?: () => void;
}) {
  return (
    <div className="flex min-h-[500px] items-center justify-center">
      <div className="w-full max-w-md rounded-xl border border-red-200 bg-red-50 p-5">
        <p className="font-semibold text-red-700">
          Erro ao realizar consulta
        </p>

        <p className="mt-2 text-sm text-red-600">{message}</p>

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="mt-4 rounded-lg bg-[#243871] px-4 py-2 text-sm font-semibold text-white"
          >
            Voltar para consulta
          </button>
        )}
      </div>
    </div>
  );
}
