import { ApiClientError } from '../lib/api'

interface ErrorBannerProps {
  error: unknown
  onDismiss?: () => void
}

export function ErrorBanner({ error, onDismiss }: ErrorBannerProps) {
  if (!error) return null

  const message =
    error instanceof Error ? error.message : 'An unexpected error occurred.'
  const details =
    error instanceof ApiClientError ? error.details : undefined

  return (
    <div
      role="alert"
      className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium">{message}</p>
          {details && details.length > 0 && (
            <ul className="mt-1.5 list-disc pl-4 space-y-0.5 text-xs text-rose-700">
              {details.map((issue, idx) => (
                <li key={`${issue.path}-${idx}`}>
                  {issue.path ? (
                    <span className="font-mono font-medium">{issue.path}: </span>
                  ) : null}
                  {issue.message}
                </li>
              ))}
            </ul>
          )}
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="text-xs font-medium text-rose-700 hover:text-rose-900 cursor-pointer"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  )
}

