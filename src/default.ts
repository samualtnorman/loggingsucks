export type LogFields<T> = Record<string, T | undefined>

export type LogContext<TCustom> = { name: string, parent: LogContext<TCustom> | undefined, custom: TCustom | undefined }

export type MakeLoggerOptions<TFieldValue, TCustom> = {
	onContext: (context: LogContext<TCustom>) => void
	onFields: (context: LogContext<TCustom>, fields: LogFields<TFieldValue>) => void
	onReturn: (context: LogContext<TCustom>, value: unknown) => void
	onThrow: (context: LogContext<TCustom>, error: unknown) => void
}

export type LogFn<TFieldValue> = (fields: LogFields<TFieldValue>) => void

export type ContextlessLogFn<TFieldValue> = (name: string, fields: LogFields<TFieldValue>) => void

export type ScopeLogsFn<TFieldValue, TCustom> = <TReturn>(
	name: string,
	callback: (_: {
		log: LogFn<TFieldValue>,
		logContext: LogContext<TCustom>,
		scopeLogs: ScopeLogsFn<TFieldValue, TCustom>,
		provideLogScope: <T>(fn: () => T) => T
	}) => TReturn
) => TReturn

export type LoggingSucks<TFieldValue, TCustom> = { scopeLogs: ScopeLogsFn<TFieldValue, TCustom>, log: ContextlessLogFn<TFieldValue> }

export const LoggingSucks = <TFieldValue, TCustom>(
	{ onContext, onFields, onReturn, onThrow }: MakeLoggerOptions<TFieldValue, TCustom>
): LoggingSucks<TFieldValue, TCustom> => {
	let currentContext: LogContext<TCustom> | undefined

	const log: ContextlessLogFn<TFieldValue> = (name, fields) => {
		const context: LogContext<TCustom> = { name, parent: currentContext, custom: undefined }

		onContext(context)
		onFields(context, fields)
	}

	const ScopeLogsFn = (parentContext: LogContext<TCustom> | undefined): ScopeLogsFn<TFieldValue, TCustom> => {
		const scopeLogs: ScopeLogsFn<TFieldValue, TCustom> = (name, callback) => {
			const context: LogContext<TCustom> = { name, parent: parentContext || currentContext, custom: undefined }

			onContext(context)

			const log: LogFn<TFieldValue> = fields => {
				onFields(context, fields)
			}

			let value
			let scopeLogs: ScopeLogsFn<TFieldValue, TCustom> | undefined
			const previousContext = currentContext

			currentContext = context

			try {
				value = callback({
					log,
					logContext: context,
					get scopeLogs() {
						return scopeLogs ||= ScopeLogsFn(context)
					},
					provideLogScope(fn) {
						const previousContext = currentContext

						currentContext = context

						try {
							return fn()
						} finally {
							currentContext = previousContext
						}
					}
				})
			} catch (error) {
				onThrow(context, error)
				throw error
			} finally {
				currentContext = previousContext
			}

			onReturn(context, value)

			return value
		}

		return scopeLogs
	}
	
	return { scopeLogs: ScopeLogsFn(undefined), log }
}
