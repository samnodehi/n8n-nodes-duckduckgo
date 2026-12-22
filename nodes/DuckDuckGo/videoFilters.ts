/**
 * Video Search filters.
 *
 * The video endpoint (`v.js`) takes its filters as one comma separated
 * parameter, `f`, with four fixed positions: time, definition, duration,
 * license. A position holds `name:value`, or nothing. The node offers the two
 * that could be checked against what comes back, in a live test on 2026-12-22:
 * with a time period every result was published within that day, week or month;
 * with `medium` every result was 4 to 20 minutes long and with `long` over 20;
 * with `short` 44 of 51 were under 4 minutes and the other 7 between 4 and 20,
 * so it is offered as "mostly" under 4 minutes. Definition `high` returned almost the unfiltered list (49
 * of 53 videos the same) and `standard` exactly the unfiltered list, and the two
 * license values returned one identical list, so neither is offered.
 *
 * Unlike the image endpoint, an unknown value here gives an empty list. The
 * tables are still closed, so that a wrong value is an error and not "no videos".
 */

export interface VideoFilters {
  timeFilter?: string;
  durationFilter?: string;
}

const TIME_VALUES: readonly string[] = ['d', 'w', 'm'];
const DURATION_VALUES: readonly string[] = ['short', 'medium', 'long'];

const SLOTS = [
  { option: 'timeFilter', label: 'Time Period', values: TIME_VALUES },
  { option: 'durationFilter', label: 'Duration', values: DURATION_VALUES },
] as const;

/** What `f` is without filters: four empty positions. */
export const NO_VIDEO_FILTERS = ',,,';

/**
 * Checks the filters the user set and returns only the ones that are set.
 * An empty or missing value means "any"; anything else that is not in the
 * table is an error naming the allowed values.
 */
export function validateVideoFilters(raw: Partial<Record<keyof VideoFilters, unknown>>): { filters: VideoFilters; error?: string } {
  const filters: VideoFilters = {};
  for (const slot of SLOTS) {
    const value = raw[slot.option];
    if (value == null || value === '') continue;
    const text = String(value);
    if (!slot.values.includes(text)) {
      return {
        filters: {},
        error:
          `Invalid ${slot.label} "${text.slice(0, 40)}" for Video Search: use ${slot.values.join(', ')} ` +
          'or leave it empty for any',
      };
    }
    filters[slot.option] = text;
  }
  return { filters };
}

/** Builds the `f` parameter. Only a value in the tables goes out, whoever the caller is. */
export function buildVideoFilterParam(filters: VideoFilters | undefined): string {
  if (!filters) return NO_VIDEO_FILTERS;
  const { timeFilter, durationFilter } = filters;
  const time = timeFilter && TIME_VALUES.includes(timeFilter) ? `publishedAfter:${timeFilter}` : '';
  const duration = durationFilter && DURATION_VALUES.includes(durationFilter) ? `videoDuration:${durationFilter}` : '';
  return [time, '', duration, ''].join(',');
}
