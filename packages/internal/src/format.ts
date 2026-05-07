/**
 * Format a number as tokens with locale-specific formatting
 * @param value - Token count to format
 * @returns Formatted token string
 */
export function formatTokens(value: number): string {
	return new Intl.NumberFormat('en-US').format(Math.round(value));
}

/**
 * Format a number as currency
 * @param value - Amount in the given currency
 * @param locale - Locale for formatting (default: 'en-US')
 * @param currency - ISO 4217 currency code (default: 'USD')
 * @returns Formatted currency string
 */
export function formatCurrency(value: number, locale?: string, currency = 'USD'): string {
	return new Intl.NumberFormat(locale ?? 'en-US', {
		style: 'currency',
		currency,
		minimumFractionDigits: 4,
		maximumFractionDigits: 4,
	}).format(value);
}

if (import.meta.vitest != null) {
	describe('formatTokens', () => {
		it('formats integers with commas', () => {
			expect(formatTokens(1234567)).toBe('1,234,567');
		});

		it('rounds non-integer values', () => {
			expect(formatTokens(1234.6)).toBe('1,235');
		});
	});

	describe('formatCurrency', () => {
		it('defaults to USD with en-US locale', () => {
			expect(formatCurrency(1.2345)).toBe('$1.2345');
		});

		it('respects locale for thousands separators', () => {
			expect(formatCurrency(1234.5678, 'en-US')).toBe('$1,234.5678');
		});

		it('formats JPY with the correct symbol', () => {
			const formatted = formatCurrency(1234.5678, 'en-US', 'JPY');
			expect(formatted.startsWith('¥')).toBe(true);
			expect(formatted).toContain('1,234');
		});

		it('formats EUR with the correct symbol', () => {
			expect(formatCurrency(1.2345, 'en-US', 'EUR')).toBe('€1.2345');
		});
	});
}
