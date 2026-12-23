# json-budget

**Fit any tool result into a token budget, without breaking its shape.**

A tool returns 500 search results and your agent's context window is gone. Cutting the string in half gives the model broken JSON. `json-budget` shrinks the *data* instead: arrays keep their first and last items and say how many were cut, long strings keep their start and end, big objects keep their first keys, and deep levels collapse to a one-line summary. The model still sees valid JSON with the real structure, and you get a guaranteed token limit.

Zero dependencies. Node 18+.

```js
import { shrinkJson } from 'json-budget';

const r = shrinkJson(searchResults, { tokens: 120 });
console.log(`${r.original} tokens -> ${r.tokens} tokens`);
messages.push({ role: 'tool', content: r.text });
```

Real output for 500 products shrunk to 120 tokens:

```
13554 tokens -> 99 tokens
{
 "query": "laptops",
 "total": 5000,
 "results": [
  { "id": 0, "title": "Product 0", "price": 500, "tags": "[…2 items]", "seller": "{…2 keys}" },
  { "id": 1, ... }, { "id": 2, ... },
  "…496 more items…",
  { "id": 499, "title": "Product 499", "price": 999, "tags": "[…2 items]", "seller": "{…2 keys}" }
 ]
}
```

(Printed with line breaks for reading; `r.text` is compact.)

## How it works

It tries nine limit sets, from generous to strict, and returns the first output that fits your budget. Each set limits the number of array items, string length, object keys and nesting depth. If even the strictest set does not fit, it falls back to a plain text cut. So `r.tokens <= tokens` always holds (for your counter).

## API

- `shrinkJson(value, { tokens = 1000, count, indent })` returns `{ value, text, tokens, truncated, original }`
- `shrinkText(text, { tokens, count })` keeps the start and end of plain text
- `shrinkToolResult(result, opts)` takes whatever a tool returned: an object, an array, a JSON string or plain text
- `shrinkMany(results, { tokens })` shrinks several results so that together they fit one budget (small ones stay whole, the big ones share the rest)
- `count(text)` is your own token counter. The default is a fast estimate of 4 characters per token. Plug in a real tokenizer for exact limits:

```js
import { encode } from 'gpt-tokenizer';
shrinkJson(data, { tokens: 500, count: (s) => encode(s).length });
```

Values that already fit are returned untouched (`truncated: false`).

## License

MIT
