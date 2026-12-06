/**
 * Image Search filters.
 *
 * The image endpoint (`i.js`) takes its filters as one comma separated
 * parameter, `f`, with six fixed positions: time, size, color, type, layout,
 * license. A position holds `name:Value`, or nothing. An unknown value is not
 * rejected: DuckDuckGo answers 200 with the unfiltered list, so a misspelt value
 * would look like a filter that works. That is why every value the node sends is
 * in a closed table here, and why anything else stops the run before a request.
 *
 * Every value in the tables was tried against the live endpoint on 2026-12-06,
 * and each one gave a result list different from the unfiltered one. For layout,
 * size (Small, Wallpaper), type gif and transparent the list also moved in the
 * direction the name says (shape, width, share of gifs and of png files). For the
 * colors, the time periods, the licenses and the other values, a different list is
 * all that was seen: whether each image really has that color or license was not
 * checked. `Large` changes the list only a little (4 to 22% of the images over
 * three queries) because the unfiltered list is already mostly large images;
 * `photo` changed 11% of the images for one query and 78% for another.
 */

/** The value of a filter as stored in the node and sent on the wire. */
type Table = readonly string[];

export interface ImageFilters {
  timeFilter?: string;
  sizeFilter?: string;
  colorFilter?: string;
  typeFilter?: string;
  layoutFilter?: string;
  licenseFilter?: string;
}

interface Slot {
  /** Name of the option in the node, which is also the key of `ImageFilters` */
  option: keyof ImageFilters;
  /** Prefix of the value on the wire (`size:Large`) */
  wire: string;
  /** What the editor calls it, used in error messages */
  label: string;
  values: Table;
}

/** In the order of the positions of `f`: the position is the index. */
export const IMAGE_FILTER_SLOTS: readonly Slot[] = [
  { option: 'timeFilter', wire: 'time', label: 'Time Period', values: ['Day', 'Week', 'Month', 'Year'] },
  { option: 'sizeFilter', wire: 'size', label: 'Size', values: ['Small', 'Medium', 'Large', 'Wallpaper'] },
  {
    option: 'colorFilter',
    wire: 'color',
    label: 'Color',
    values: [
      'Monochrome', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Pink', 'Brown', 'Black', 'Gray', 'Teal', 'White',
    ],
  },
  { option: 'typeFilter', wire: 'type', label: 'Image Type', values: ['photo', 'clipart', 'gif', 'transparent', 'line'] },
  { option: 'layoutFilter', wire: 'layout', label: 'Layout', values: ['Square', 'Tall', 'Wide'] },
  {
    option: 'licenseFilter',
    wire: 'license',
    label: 'License',
    values: ['Public', 'Share', 'ShareCommercially', 'Modify', 'ModifyCommercially'],
  },
];

/** What `f` was before there were filters: six empty positions. */
export const NO_IMAGE_FILTERS = ',,,,,';

/**
 * Checks the filters the user set and returns only the ones that are set.
 * An empty value or a missing one means "any", as the first entry of every
 * list in the editor does. Anything else that is not in the table is an error
 * naming the allowed values, not an unfiltered search that looks filtered.
 */
export function validateImageFilters(raw: Partial<Record<keyof ImageFilters, unknown>>): { filters: ImageFilters; error?: string } {
  const filters: ImageFilters = {};
  for (const slot of IMAGE_FILTER_SLOTS) {
    const value = raw[slot.option];
    if (value == null || value === '') continue;
    const text = String(value);
    if (!slot.values.includes(text)) {
      return {
        filters: {},
        error:
          `Invalid ${slot.label} "${text.slice(0, 40)}" for Image Search: use ${slot.values.join(', ')} ` +
          'or leave it empty for any',
      };
    }
    filters[slot.option] = text;
  }
  return { filters };
}

/** Builds the `f` parameter from filters that `validateImageFilters` accepted. */
export function buildImageFilterParam(filters: ImageFilters | undefined): string {
  if (!filters) return NO_IMAGE_FILTERS;
  return IMAGE_FILTER_SLOTS
    .map(slot => {
      const value = filters[slot.option];
      // Only a value in the table goes out, whoever the caller is
      return value && slot.values.includes(value) ? `${slot.wire}:${value}` : '';
    })
    .join(',');
}

/** True when at least one filter is set. */
export function hasImageFilters(filters: ImageFilters | undefined): boolean {
  return !!filters && Object.keys(filters).length > 0;
}
