---
id: guide.component.table
title: Tables
summary: Set column widths and add sorting, filtering, and sticky headings to
  HTML tables while preserving source order in Markdown.
type: reference
area: components
subarea: components-visuals
canonical: /author/components/tables
---

# Tables

> Documentation index: [llms.min.txt](https://www.shoalrun.com/llms.min.txt) · Document manifest: [documents.json](https://www.shoalrun.com/documents.json)

Navigation section: [Reference](https://www.shoalrun.com/.well-known/shoalrun/navigation/reference-tab-50f26fe22670.txt) (ID: reference-tab). [All sections and pages](https://www.shoalrun.com/llms.min.txt)

Breadcrumbs: [Reference](https://www.shoalrun.com/cli.md) > Components > Tables

**Updated: 2026-12-16.**

Ordinary Markdown tables work without a component. Wrap one table in `<Table>` to set column widths or add sorting, filtering, and sticky headings in HTML.

## Syntax

```mdx
<Table widths="30% auto 9rem" sort filter sticky>

| Name | Environment | Status |
| --- | --- | --- |
| Accounts | Production | Enabled |
| Invoices | Sandbox | Disabled |

</Table>
```

## Attributes

Sorting since 1.3.0

`filter`, `sticky`, and `sort` are bare boolean attributes. Use them independently or combine them. `filter="true"` and `sort={true}` aren't accepted. `<Table>` takes exactly one Markdown table and no other content. Its complete table, without controls, appears in the [Markdown twin](https://www.shoalrun.com/author/components/tables.md).

## Set column widths

Since 1.5.0

Give `widths` one value per column, from left to right. In the example above, `widths="30% auto 9rem"` gives Name 30% of the table and Status 9rem. Environment takes the remaining space. Try resizing the page to see how the columns below adjust.

Use spaces or commas between values. Choose a positive percentage up to 100%, a positive length in `px`, `em`, `rem`, or `ch`, or `auto`. Multiple `auto` columns share the remaining space. The build rejects invalid widths and lists that don't match the column count.

Use `<Table widths="25% 75%">` for a two-column table without controls. Omit `widths` to let the browser size columns from their content.

## Try the controls

Activate a heading's sort button to order the rows ascending, then activate it again for descending order. Focus a button and press Enter or Space to sort with the keyboard. Filter this table by a name, environment, or status. Several words must all occur in a row; matching ignores case. Press Escape in the filter box to clear it. Scroll inside the table to keep the headings visible.

| Name     | Environment | Status   |
| -------- | ----------- | -------- |
| Accounts | Production  | Enabled  |
| Billing  | Sandbox     | Enabled  |
| Catalog  | Production  | Disabled |
| Delivery | Sandbox     | Disabled |
| Events   | Production  | Enabled  |
| Files    | Sandbox     | Enabled  |
| Groups   | Production  | Disabled |
| History  | Sandbox     | Enabled  |
| Invoices | Production  | Enabled  |
| Jobs     | Sandbox     | Disabled |
| Keys     | Production  | Enabled  |
| Limits   | Sandbox     | Enabled  |
| Metrics  | Production  | Disabled |
| Notes    | Sandbox     | Enabled  |
| Orders   | Production  | Enabled  |
| Profiles | Sandbox     | Disabled |

## Sort a column

Numeric columns containing only signed decimal numbers, apart from empty cells, sort by value. Other columns use case-insensitive natural text order, so `Item 2` precedes `Item 10`. Dates, currencies, and values with units use text ordering. Equal values keep their source order; empty cells stay last in either direction.

Try numeric sorting in this smaller table. Sorting works without a filter box:

| Item    | Requests | Change |
| ------- | -------: | -----: |
| Item 10 |     1200 |   -2.5 |
| Item 2  |       80 |     10 |
| Item 1  |       15 |    -10 |
| Item 3  |       80 |    2.5 |
| Item 4  |          |        |

## HTML, Markdown, and agents

Sorting and filtering need JavaScript. Sorting adds consistently sized vector indicators that inherit theme colors, with a visible keyboard focus state and `aria-sort` on the active heading. Sorting retains the current filter. Without JavaScript, sort controls aren't added, the filter field stays hidden, and all rows remain in their original order. Column widths and sticky headings use CSS and still work without JavaScript. On narrow screens the table scrolls horizontally. Keyboard users can focus the scrollable table region.

The Markdown twin keeps both tables in source order and omits the column widths. Application exports preserve that source order too; browser sorting doesn't reorder the authored content. Agents and text-only readers don't need the filter to find a row. Use an ordinary Markdown table when these HTML controls are unnecessary.
