import type { ConvertedCurrencyOptions } from '@ccusage/terminal/table';
import * as v from 'valibot';
import { BASE_CURRENCY } from './_consts.ts';

/**
 * Validates an ISO 4217 currency code argument from the CLI.
 *
 * Accepts the three-letter format (case-insensitive) and normalises to upper
 * case. Throws with a friendly message when the input is malformed so the
 * Gunshi parser surfaces it as a usage error.
 */
const currencyCodeSchema = v.pipe(
	v.string('Currency must be an ISO 4217 code (e.g. JPY, EUR)'),
	v.transform((value) => value.toUpperCase()),
	v.regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO 4217 code (e.g. JPY, EUR)'),
);

/**
 * Validates a positive exchange rate value.
 */
const exchangeRateSchema = v.pipe(
	v.number('Exchange rate must be a positive number'),
	v.finite('Exchange rate must be finite'),
	v.minValue(Number.MIN_VALUE, 'Exchange rate must be greater than 0'),
);

/**
 * Parses the `--currency` CLI argument into an upper-case ISO 4217 code.
 */
export function parseCurrencyArg(value: string): string {
	return v.parse(currencyCodeSchema, value);
}

/**
 * Parses the `--exchange-rate` CLI argument into a positive number.
 */
export function parseExchangeRateArg(value: string): number {
	const parsed = Number(value);
	return v.parse(exchangeRateSchema, parsed);
}

/**
 * Resolves the converted-currency display options from raw CLI inputs.
 *
 * Behaviour:
 * - Both `currency` and `exchangeRate` unset → returns `undefined` (legacy mode).
 * - Both set → returns options including `locale`.
 * - Same code as the base currency → returns `undefined` (no-op).
 * - Only one set → throws so the user fixes the invocation.
 *
 * @throws Error when only one of the two flags is provided.
 */
export function resolveConvertedCurrency(input: {
	currency?: string;
	exchangeRate?: number;
	locale?: string;
}): ConvertedCurrencyOptions | undefined {
	const { currency, exchangeRate, locale } = input;
	if (currency == null && exchangeRate == null) {
		return undefined;
	}
	if (currency == null || exchangeRate == null) {
		throw new Error(
			'`--currency` and `--exchange-rate` must be provided together. ' +
				'Pass both flags (e.g. `--currency JPY --exchange-rate 155.5`) or omit both.',
		);
	}
	if (currency === BASE_CURRENCY) {
		return undefined;
	}
	return { currency, exchangeRate, locale };
}

/**
 * Returns the conversion meta to embed in JSON output. Empty object when no
 * conversion is requested so the existing JSON shape stays untouched.
 */
export function convertedJsonMeta(options: ConvertedCurrencyOptions | undefined): {
	currency?: string;
	exchangeRate?: number;
} {
	if (options == null) {
		return {};
	}
	return { currency: options.currency, exchangeRate: options.exchangeRate };
}

/**
 * Returns the converted-cost field for a JSON entry. Returns an empty object
 * when no conversion is requested so callers can spread it unconditionally
 * without affecting baseline output.
 */
export function convertedCostField(
	totalCost: number,
	options: ConvertedCurrencyOptions | undefined,
): { convertedCost?: number } {
	if (options == null) {
		return {};
	}
	return { convertedCost: totalCost * options.exchangeRate };
}

if (import.meta.vitest != null) {
	describe('parseCurrencyArg', () => {
		it('uppercases the value', () => {
			expect(parseCurrencyArg('jpy')).toBe('JPY');
		});

		it('rejects non-3-letter codes', () => {
			expect(() => parseCurrencyArg('JP')).toThrow();
			expect(() => parseCurrencyArg('JPYY')).toThrow();
			expect(() => parseCurrencyArg('JP1')).toThrow();
		});
	});

	describe('parseExchangeRateArg', () => {
		it('parses positive numbers', () => {
			expect(parseExchangeRateArg('155.5')).toBe(155.5);
		});

		it('rejects zero, negative, and non-finite values', () => {
			expect(() => parseExchangeRateArg('0')).toThrow();
			expect(() => parseExchangeRateArg('-1')).toThrow();
			expect(() => parseExchangeRateArg('abc')).toThrow();
			expect(() => parseExchangeRateArg('Infinity')).toThrow();
		});
	});

	describe('resolveConvertedCurrency', () => {
		it('returns undefined when both flags are absent', () => {
			expect(resolveConvertedCurrency({})).toBeUndefined();
		});

		it('returns options when both flags are present', () => {
			expect(
				resolveConvertedCurrency({
					currency: 'JPY',
					exchangeRate: 155.5,
					locale: 'ja-JP',
				}),
			).toEqual({ currency: 'JPY', exchangeRate: 155.5, locale: 'ja-JP' });
		});

		it('throws when only one flag is provided', () => {
			expect(() => resolveConvertedCurrency({ currency: 'JPY' })).toThrow();
			expect(() => resolveConvertedCurrency({ exchangeRate: 155.5 })).toThrow();
		});

		it('returns undefined when the requested currency equals the base', () => {
			expect(resolveConvertedCurrency({ currency: 'USD', exchangeRate: 1 })).toBeUndefined();
		});
	});

	describe('convertedJsonMeta', () => {
		it('returns empty when no conversion', () => {
			expect(convertedJsonMeta(undefined)).toEqual({});
		});

		it('returns currency/exchangeRate when conversion is set', () => {
			expect(convertedJsonMeta({ currency: 'JPY', exchangeRate: 155.5 })).toEqual({
				currency: 'JPY',
				exchangeRate: 155.5,
			});
		});
	});

	describe('convertedCostField', () => {
		it('returns empty when no conversion', () => {
			expect(convertedCostField(10, undefined)).toEqual({});
		});

		it('multiplies totalCost by exchangeRate', () => {
			expect(convertedCostField(2, { currency: 'JPY', exchangeRate: 150 })).toEqual({
				convertedCost: 300,
			});
		});
	});
}
