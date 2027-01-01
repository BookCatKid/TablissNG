import "./Quote.sass";

import type { FC } from "react";

import { useCachedEffect, useDebounce } from "../../../hooks";
import { getQuote } from "./api";
import { defaultData, Props } from "./types";

const Quote: FC<Props> = (props) => {
  const { cache, data = defaultData } = props;
  const categories = useDebounce(data.hitokotoCategories, 500);
  const filters =
    data.category === "hitokoto" ? data.hitokotoCategories : undefined;
  const pending = filters && filters !== categories;

  useCachedEffect(
    props,
    (signal) => getQuote(data.category, signal, filters),
    pending ? null : data.timeout,
    [data.category, filters],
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
