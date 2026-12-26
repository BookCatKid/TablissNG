import "./QuoteSettings.sass";

import type { FC } from "react";
import { defineMessages, FormattedMessage } from "react-intl";

import { pluginMessages, timingMessages } from "../../../locales/messages";
import { HOURS, MINUTES } from "../../../utils";
import { defaultData, Props } from "./types";

const hitokotoCategories = defineMessages({
  a: {
    id: "plugins.quotes.hitokoto.anime",
    defaultMessage: "Anime",
    description: "Hitokoto quote category",
  },
  b: {
    id: "plugins.quotes.hitokoto.manga",
    defaultMessage: "Manga",
    description: "Hitokoto quote category",
  },
  c: {
    id: "plugins.quotes.hitokoto.games",
    defaultMessage: "Games",
    description: "Hitokoto quote category",
  },
  d: {
    id: "plugins.quotes.hitokoto.literature",
    defaultMessage: "Literature",
    description: "Hitokoto quote category",
  },
  e: {
    id: "plugins.quotes.hitokoto.original",
    defaultMessage: "Original",
    description: "Hitokoto quote category",
  },
  f: {
    id: "plugins.quotes.hitokoto.internet",
    defaultMessage: "Internet",
    description: "Hitokoto quote category",
  },
  g: {
    id: "plugins.quotes.hitokoto.other",
    defaultMessage: "Other",
    description: "Hitokoto quote category",
  },
  h: {
    id: "plugins.quotes.hitokoto.film",
    defaultMessage: "Film & TV",
    description: "Hitokoto quote category",
  },
  i: {
    id: "plugins.quotes.hitokoto.poetry",
    defaultMessage: "Poetry",
    description: "Hitokoto quote category",
  },
  j: {
    id: "plugins.quotes.hitokoto.music",
    defaultMessage: "NetEase Cloud Music",
    description: "Hitokoto quote category",
  },
  k: {
    id: "plugins.quotes.hitokoto.philosophy",
    defaultMessage: "Philosophy",
    description: "Hitokoto quote category",
  },
  l: {
    id: "plugins.quotes.hitokoto.humor",
    defaultMessage: "Humor",
    description: "Hitokoto quote category",
  },
});

const QuoteSettings: FC<Props> = ({ data = defaultData, setData }) => (
  <div className="QuoteSettings">
    {/* <h5><FormattedMessage
          id="plugins.quotes.dailyQuotes"
          defaultMessage="Daily Quotes"
          description="Daily Quotes title"
        /></h5>
    {categories.map((category) => (
      <label key={category.key}>
        <input
          type="radio"
          checked={data.category === category.key}
          onChange={() => setData({ category: category.key })}
        />{" "}
        {category.name}
      </label>
    ))}
    <p>
    <FormattedMessage
          {...pluginMessages.poweredBy}
        />{" "}
      <a
        href="https://theysaidso.com/"
        target="_blank"
        rel="noopener noreferrer"
      >
        They Said So
      </a>
    </p> */}
    <p>
      <FormattedMessage
        id="plugins.quotes.unavailableNotice"
        defaultMessage="Daily Quotes from 'They Said So' are no longer available, I apologize for the inconvenience this may have caused."
        description="Notice about unavailable quotes service"
      />
    </p>
    <label>
      <input
        type="radio"
        checked={data.category === "dwyl"}
        onChange={() => setData({ ...data, category: "dwyl" })}
      />{" "}
      <FormattedMessage
        id="plugins.quotes.dwylQuotes"
        defaultMessage="Quotes from 'dwyl'"
        description="DWYL quotes option"
      />
    </label>
    <p>
      <FormattedMessage {...pluginMessages.poweredBy} />{" "}
      <a
        href="https://github.com/dwyl/quotes"
        target="_blank"
        rel="noopener noreferrer"
      >
        DWYL Quotes
      </a>
    </p>
    <label>
      <input
        type="radio"
        checked={data.category === "quotable"}
        onChange={() => setData({ ...data, category: "quotable" })}
      />{" "}
      <FormattedMessage
        id="plugins.quotes.quotableQuote"
        defaultMessage="Random Quotable Quote"
        description="Quotable quotes option"
      />
    </label>
    <p>
      <FormattedMessage {...pluginMessages.poweredBy} />{" "}
      <a
        href="https://github.com/lukePeavey/quotable"
        target="_blank"
        rel="noopener noreferrer"
      >
        Quotable
      </a>
    </p>

    <label>
      <input
        type="radio"
        checked={data.category === "randomBible"}
        onChange={() => setData({ ...data, category: "randomBible" })}
      />{" "}
      <FormattedMessage
        id="plugins.quotes.randomBibleVerse"
        defaultMessage="Random Bible Verse"
        description="Bible verse option"
      />
    </label>
    <p>
      <FormattedMessage
        id="plugins.quotes.randomBibleVerseDescription"
        defaultMessage="Top inspirational verses from the Bible."
        description="Bible verse description"
      />
    </p>

    <label>
      <input
        type="radio"
        checked={data.category === "hitokoto"}
        onChange={() => setData({ ...data, category: "hitokoto" })}
      />{" "}
      <FormattedMessage
        id="plugins.quotes.hitokoto"
        defaultMessage="Hitokoto (Chinese quotes)"
        description="Hitokoto quotes option"
      />
    </label>
    <p>
      <FormattedMessage {...pluginMessages.poweredBy} />{" "}
      <a href="https://hitokoto.cn/" target="_blank" rel="noopener noreferrer">
        Hitokoto
      </a>
    </p>

    {data.category === "hitokoto" && (
      <fieldset className="HitokotoCategories">
        <legend>
          <FormattedMessage
            id="plugins.quotes.hitokoto.categories"
            defaultMessage="Categories"
            description="Heading for the Hitokoto category checkboxes"
          />
        </legend>
        <p className="info">
          <FormattedMessage
            id="plugins.quotes.hitokoto.hint"
            defaultMessage="Leave all boxes unchecked for a random quote from any category."
            description="Hint for the Hitokoto category filter"
          />
        </p>
        <div className="u-grid-2col">
          {Object.entries(hitokotoCategories).map(([key, message]) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={data.hitokotoCategories.includes(key)}
                onChange={(event) =>
                  setData({
                    ...data,
                    hitokotoCategories: event.target.checked
                      ? [...data.hitokotoCategories, key]
                      : data.hitokotoCategories.filter((id) => id !== key),
                  })
                }
              />
              <FormattedMessage {...message} />
            </label>
          ))}
        </div>
      </fieldset>
    )}

    <h5>
      <FormattedMessage
        id="plugins.quotes.hourlyQuotes"
        defaultMessage="Hourly Quotes"
        description="Hourly Quotes title"
      />
    </h5>
    <label>
      <input
        type="radio"
        checked={data.category === "developerexcuses"}
        onChange={() => setData({ ...data, category: "developerexcuses" })}
      />{" "}
      <FormattedMessage
        id="plugins.quotes.developerExcuses"
        defaultMessage="Developer Excuses"
        description="Developer excuses option"
      />
    </label>
    <p>
      <FormattedMessage {...pluginMessages.poweredBy} />{" "}
      <a
        href="http://www.developerexcuses.com/"
        target="_blank"
        rel="noopener noreferrer"
      >
        Developer Excuses
      </a>
    </p>

    <label>
      <FormattedMessage
        id="plugins.quotes.showANewQuote"
        defaultMessage="Show a new quote"
        description="Show a new quote title"
      />
      <select
        value={data.timeout}
        onChange={(event) =>
          setData({ ...data, timeout: Number(event.target.value) })
        }
      >
        <option value={5 * MINUTES}>
          <FormattedMessage {...timingMessages.every5min} />
        </option>
        <option value={15 * MINUTES}>
          <FormattedMessage {...timingMessages.every15min} />
        </option>
        <option value={HOURS}>
          <FormattedMessage {...timingMessages.everyHour} />
        </option>
        <option value={24 * HOURS}>
          <FormattedMessage {...timingMessages.everyDay} />
        </option>
        <option value={7 * 24 * HOURS}>
          <FormattedMessage {...timingMessages.everyWeek} />
        </option>
      </select>
    </label>
  </div>
);

export default QuoteSettings;
