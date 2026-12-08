import "./Quote.sass";

import {
  type CSSProperties,
  type FC,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { FormattedMessage } from "react-intl";

import { useCachedEffect } from "../../../hooks";
import { sectionMessages } from "../../../locales/messages";
import { getQuote } from "./api";
import { defaultData, Props, quoteWidth } from "./types";

const Quote: FC<Props> = ({ cache, data = defaultData, setCache, loader }) => {
  const textRef = useRef<HTMLElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogTitleId = useId();
  const [overflows, setOverflows] = useState(false);

  useCachedEffect(
    () => {
      getQuote(loader, data.category ?? "quotable").then(setCache);
    },
    cache ? cache.timestamp + data.timeout : 0,
    [data.category],
  );

  useEffect(() => {
    const text = textRef.current;
    if (!text) return;
    const measure = () =>
      setOverflows(text.scrollHeight > text.clientHeight + 1);
    const observer = new ResizeObserver(measure);
    observer.observe(text);
    return () => observer.disconnect();
  }, [cache?.quote, cache?.author]);

  if (!cache) return null;

  return (
    <div
      className="Quote"
      style={
        { "--quote-width": `${quoteWidth(data.maxWidth)}ch` } as CSSProperties
      }
    >
      <figure className="QuoteText" ref={textRef}>
        <blockquote className="QuoteContent">{`“${cache.quote}”`}</blockquote>
        {cache.author && (
          <figcaption className="QuoteAuthor">{`— ${cache.author}`}</figcaption>
        )}
      </figure>
      {overflows && (
        <button
          className="QuoteReadFull"
          type="button"
          onClick={() => dialogRef.current?.showModal()}
        >
          <FormattedMessage
            id="plugins.quotes.readFull"
            defaultMessage="Read full quote"
            description="Expand a quote that is too tall to fit on the dashboard"
          />
        </button>
      )}
      <dialog
        className="QuoteDialog"
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <header>
          <h2 id={dialogTitleId}>
            <FormattedMessage
              id="plugins.quotes.fullQuote"
              defaultMessage="Full quote"
              description="Title of the expanded quote dialog"
            />
          </h2>
          <button
            className="button button--secondary"
            type="button"
            onClick={() => dialogRef.current?.close()}
          >
            <FormattedMessage {...sectionMessages.close} />
          </button>
        </header>
        <blockquote>{`“${cache.quote}”`}</blockquote>
        {cache.author && (
          <p className="QuoteDialogAuthor">{`— ${cache.author}`}</p>
        )}
      </dialog>
    </div>
  );
};

export default Quote;
