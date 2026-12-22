import "./Quote.sass";

import { type FC, useRef, useState } from "react";
import { FormattedMessage } from "react-intl";

import { useCachedEffect, useDebounce } from "../../../hooks";
import { MINUTES } from "../../../utils";
import { getQuote } from "./api";
import { defaultData, Props } from "./types";

const Quote: FC<Props> = ({ cache, data = defaultData, setCache, loader }) => {
  const categories = useDebounce(data.hitokotoCategories, 500);
  const filter = data.category === "hitokoto" ? categories.join() : undefined;
  const currentQuote =
    cache?.hitokotoCategories?.join() === filter ? cache : undefined;
  const [retryAt, setRetryAt] = useState<number | null>(null);
  const requestRef = useRef(0);

  useCachedEffect(
    () => {
      const request = ++requestRef.current;
      getQuote(loader, data.category ?? "quotable", categories)
        .then((next) => {
          if (request !== requestRef.current) return;
          setCache(next);
          setRetryAt(null);
        })
        .catch(() => {
          if (request !== requestRef.current) return;
          setRetryAt(Date.now() + MINUTES);
        });
    },
    retryAt ?? (currentQuote ? currentQuote.timestamp + data.timeout : 0),
    [data.category, filter],
  );

  if (!currentQuote) {
    if (!retryAt) return null;
    return (
      <div className="Quote">
        <FormattedMessage
          id="plugins.quotes.loadFailed"
          defaultMessage="Couldn't load a quote. Retrying in a minute."
          description="Shown when no quote is available after a failed request"
        />
      </div>
    );
  }

  return (
    <div className="Quote">
      <h4 className="QuoteContent">
        “{currentQuote.quote}”
        {currentQuote.author && (
          <sub>
            <br />
            &mdash; {currentQuote.author}
          </sub>
        )}
      </h4>
    </div>
  );
};

export default Quote;
