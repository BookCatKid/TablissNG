import "./Quote.sass";

import type { FC } from "react";

import { useCachedEffect } from "../../../hooks";
import { getQuote } from "./api";
import { defaultData, Props } from "./types";

const Quote: FC<Props> = (props) => {
  const { cache, data = defaultData } = props;
  useCachedEffect(
    props,
    (signal) => getQuote(data.category, signal),
    data.timeout,
    [data.category],
  );

  if (!cache) return null;

  return (
    <div className="Quote">
      <h4 className="QuoteContent">
        “{cache.quote}”
        {cache.author && (
          <sub>
            <br />
            &mdash; {cache.author}
          </sub>
        )}
      </h4>
    </div>
  );
};

export default Quote;
