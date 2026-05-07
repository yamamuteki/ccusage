import type { ConvertedCurrencyOptions } from '@ccusage/terminal/table';
import type { CostMode } from '../_types.ts';
import type { UsageData } from '../data-loader.ts';
import process from 'node:process';
import { formatCurrency, formatNumber, ResponsiveTable } from '@ccusage/terminal/table';
import { Result } from '@praha/byethrow';
import { convertedCostField, convertedJsonMeta } from '../_currency.ts';
import { formatDateCompact } from '../_date-utils.ts';
import { processWithJq } from '../_jq-processor.ts';
import { loadSessionUsageById } from '../data-loader.ts';
import { log, logger } from '../logger.ts';

export type SessionIdContext = {
	values: {
		id: string;
		mode: CostMode;
		offline: boolean;
		jq?: string;
		timezone?: string;
		locale: string; // normalized to non-optional to avoid touching data-loader
		converted?: ConvertedCurrencyOptions;
	};
};

/**
 * Handles the session ID lookup and displays usage data.
 */
export async function handleSessionIdLookup(
	ctx: SessionIdContext,
	useJson: boolean,
): Promise<void> {
	const sessionUsage = await loadSessionUsageById(ctx.values.id, {
		mode: ctx.values.mode,
		offline: ctx.values.offline,
	});

	if (sessionUsage == null) {
		if (useJson) {
			log(JSON.stringify(null));
		} else {
			logger.warn(`No session found with ID: ${ctx.values.id}`);
		}
		process.exit(0);
	}

	const converted = ctx.values.converted;

	if (useJson) {
		const jsonOutput = {
			sessionId: ctx.values.id,
			totalCost: sessionUsage.totalCost,
			...convertedCostField(sessionUsage.totalCost, converted),
			totalTokens: calculateSessionTotalTokens(sessionUsage.entries),
			entries: sessionUsage.entries.map((entry) => {
				const costUSD = entry.costUSD ?? 0;
				return {
					timestamp: entry.timestamp,
					inputTokens: entry.message.usage.input_tokens,
					outputTokens: entry.message.usage.output_tokens,
					cacheCreationTokens: entry.message.usage.cache_creation_input_tokens ?? 0,
					cacheReadTokens: entry.message.usage.cache_read_input_tokens ?? 0,
					model: entry.message.model ?? 'unknown',
					costUSD,
					...convertedCostField(costUSD, converted),
				};
			}),
			...convertedJsonMeta(converted),
		};

		if (ctx.values.jq != null) {
			const jqResult = await processWithJq(jsonOutput, ctx.values.jq);
			if (Result.isFailure(jqResult)) {
				logger.error(jqResult.error.message);
				process.exit(1);
			}
			log(jqResult.value);
		} else {
			log(JSON.stringify(jsonOutput, null, 2));
		}
	} else {
		logger.box(`Claude Code Session Usage - ${ctx.values.id}`);

		const totalTokens = calculateSessionTotalTokens(sessionUsage.entries);

		const totalLine =
			converted != null
				? `Total Cost: ${formatCurrency(sessionUsage.totalCost)} / ${formatCurrency(
						sessionUsage.totalCost * converted.exchangeRate,
						converted.currency,
						converted.locale,
					)}`
				: `Total Cost: ${formatCurrency(sessionUsage.totalCost)}`;
		log(totalLine);
		log(`Total Tokens: ${formatNumber(totalTokens)}`);
		log(`Total Entries: ${sessionUsage.entries.length}`);
		log('');

		if (sessionUsage.entries.length > 0) {
			const head = [
				'Timestamp',
				'Model',
				'Input',
				'Output',
				'Cache Create',
				'Cache Read',
				'Cost (USD)',
			];
			const colAligns: ('left' | 'right')[] = [
				'left',
				'left',
				'right',
				'right',
				'right',
				'right',
				'right',
			];
			if (converted != null) {
				head.push(`Cost (${converted.currency})`);
				colAligns.push('right');
			}
			const table = new ResponsiveTable({
				head,
				style: { head: ['cyan'] },
				colAligns,
			});

			for (const entry of sessionUsage.entries) {
				const costUSD = entry.costUSD ?? 0;
				const row: (string | number)[] = [
					formatDateCompact(entry.timestamp, ctx.values.timezone, ctx.values.locale),
					entry.message.model ?? 'unknown',
					formatNumber(entry.message.usage.input_tokens),
					formatNumber(entry.message.usage.output_tokens),
					formatNumber(entry.message.usage.cache_creation_input_tokens ?? 0),
					formatNumber(entry.message.usage.cache_read_input_tokens ?? 0),
					formatCurrency(costUSD),
				];
				if (converted != null) {
					row.push(
						formatCurrency(costUSD * converted.exchangeRate, converted.currency, converted.locale),
					);
				}
				table.push(row);
			}

			log(table.toString());
		}
	}
}

function calculateSessionTotalTokens(entries: UsageData[]): number {
	return entries.reduce((sum, entry) => {
		const usage = entry.message.usage;
		return (
			sum +
			usage.input_tokens +
			usage.output_tokens +
			(usage.cache_creation_input_tokens ?? 0) +
			(usage.cache_read_input_tokens ?? 0)
		);
	}, 0);
}
