import "./Quote.sass";

import type { CSSProperties, FC } from "react";

import { useCachedEffect } from "../../../hooks";
import { getQuote } from "./api";
import { defaultData, Props, quoteWidth } from "./types";

const Quote: FC<Props> = ({ cache, data = defaultData, setCache, loader }) => {
  useCachedEffect(
    () => {
      getQuote(loader, data.category ?? "quotable").then(setCache);
    },
    cache ? cache.timestamp + data.timeout : 0,
    [data.category],
  );

  if (!cache) return null;

  return (
    <figure
      className="Quote"
      style={
        { "--quote-width": `${quoteWidth(data.maxWidth)}ch` } as CSSProperties
      }
    >
      <blockquote className="QuoteContent">“{cache.quote}”</blockquote>
      {cache.author && (
        <figcaption className="QuoteAuthor">&mdash; {cache.author}</figcaption>
      )}
    </figure>
  );
};

export default Quote;
