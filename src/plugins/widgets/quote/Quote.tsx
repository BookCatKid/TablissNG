import "./Quote.sass";

import { type FC, useRef, useState } from "react";
import { FormattedMessage } from "react-intl";

import { useCachedEffect, useDebounce, usePageVisible } from "../../../hooks";
import { MINUTES } from "../../../utils";
import { getQuote } from "./api";
import { defaultData, Props } from "./types";

const Quote: FC<Props> = ({ cache, data = defaultData, setCache, loader }) => {
  const category = data.category ?? "quotable";
  const categories = useDebounce(data.hitokotoCategories, 500);
  const key =
    category === "hitokoto"
      ? `hitokoto:${[...categories].sort().join()}`
      : category;
  const currentQuote = cache?.key === key ? cache : undefined;
  const [failure, setFailure] = useState<{ key: string; retryAt: number }>();
  if (failure && failure.key !== key) setFailure(undefined);
  const expires =
    failure?.retryAt ??
    (currentQuote ? currentQuote.timestamp + data.timeout : 0);
  const visible = usePageVisible();
  const requestRef = useRef(0);

  useCachedEffect(
    () => {
      const request = ++requestRef.current;
      if (!visible) return;
      getQuote(loader, category, categories)
        .then((next) => {
          if (request !== requestRef.current) return;
          setCache({ ...next, key });
          setFailure(undefined);
        })
        .catch(() => {
          if (request !== requestRef.current) return;
          setFailure({ key, retryAt: Date.now() + MINUTES });
        });
    },
    visible ? expires : Infinity,
    [key],
  );

  if (!currentQuote) {
    if (!failure) return null;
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
