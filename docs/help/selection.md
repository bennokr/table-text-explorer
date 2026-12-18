# Highlight and filter

Highlighting previews records; filtering explicitly restricts the visible population.

## Example

Type `score>=30` to highlight matching visible records. Add `AND category="A"` to narrow the preview.

## Steps

1. Brush a chart, select table rows, or type a query.
2. Inspect the highlight and its [descriptions](descriptions.md).
3. Choose the toolbar filter button to commit the highlighted visible records.

## Interpreting the result

Filtering clears the query and highlight, retaining matching record IDs. The bottom-left count shows the filtered population. Without a highlight, descriptions cover that population. Nothing is refitted.

The × button clears selection and query while keeping filters. The reset-filter button restores all records. A changed brush clears the preview query; moving between records inside the same highlight keeps it. Table selection preview affects only the table.

## Mark records as a column

Use **⚑ Mark as column…** next to the filter button to keep a named copy of a highlight or the current filtered records. Choose which records to mark, enter a new column name, and choose **Create column**. The preview shows how many records go on each side, including records hidden by the current filter.

The new column contains `true` for **Included** and `false` for **Outside saved set**. Records hidden by a filter are outside the saved set, even if they might have matched the original search. Membership is fixed when you create the column. Hover over its table heading to see the captured counts and the query, when available. Creating a column keeps the current highlight and filter in place.

Find the column in search suggestions to highlight either value, then use the filter button to restrict the visible records. You can also color a chart or choose the column under **Saved selections** in the descriptions panel. The table export includes the column. Choose **All original records** in Exports to download both sides even while a filter is active.

## The search box

The search box holds conditions as removable tokens, then the condition you are typing. Enter turns what you typed into a token; the next one narrows the query with AND, and a token's × (or Backspace on an empty field) widens it again. Clicking a phrase, a value or a cluster does the same. A query with OR or parentheses becomes one token. The × button at the right end clears everything.

Suggestions appear as you type: an empty box lists the variables with their types, then the operators that fit the column, then its values with counts (or frequent words of a text column, and `null` for missing values). Arrow keys and Enter or Tab choose; choosing a value completes the token. A token for a cluster shows the cluster's color and first phrase while its legend is on screen; hovering it lights up the legend row.

## Settings

Queries support variable names, comparisons, parentheses and AND/OR/NOT.

- `variable:value` searches substrings; `variable:prefix*` searches word prefixes.
- `variable="value"` matches an exact value; `variable=null` matches metadata-defined missing values.
- `variable="null"` matches the literal category named null.
- `notes~"follow up"` matches exact phrases with lexical token/punctuation boundaries.
- Clicking a phrase or facet adds a token (AND) and skips already-required duplicate conditions; Alt-click adds NOT.

## Troubleshooting

An invalid query leaves the last valid highlight intact; correct it or clear the preview before filtering.

Use OR explicitly for alternative values of the same variable. Two different exact values joined with AND will usually match nothing.
