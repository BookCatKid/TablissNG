import "./Search.sass";

import type {
  ChangeEvent,
  FormEvent,
  KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { FC, useEffect, useRef, useState } from "react";
import { defineMessages, useIntl } from "react-intl";

import { useKeyPress } from "../../../hooks";
import { Icon } from "../../../icons";
import { isSpecialUrl } from "../../../utils";
import {
  getJsonSuggestions,
  getSuggestions,
  getWikipediaSuggestions,
  WikipediaSuggestionResult,
} from "./getSuggestions";
import Suggestions from "./Suggestions";
import { defaultData, Props } from "./types";
import {
  getDirectUrl,
  getSearchUrl,
  getSuggestJsonUrl,
  getSuggestUrl,
} from "./utils";

const SUGGESTION_DEBOUNCE_MS = 200;

export const messages = defineMessages({
  placeholder: {
    id: "plugins.search.placeholder",
    description: "Placeholder text to show in the search box before typing",
    defaultMessage: "Type to search",
  },
  firefoxRestriction: {
    id: "plugins.search.firefoxRestriction",
    defaultMessage:
      "Sorry, Firefox restricts access to this type of URL. This is completely out of my control.",
    description: "Error message when Firefox prevents opening a special URL",
  },
});

const Search: FC<Props> = ({ data = defaultData }) => {
  const searchInput = useRef<HTMLInputElement>(null);
  const previousValue = useRef("");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<number>();
  const [suggestions, setSuggestions] =
    useState<(string | WikipediaSuggestionResult)[]>();

  const intl = useIntl();
  const placeholder =
    data.placeholderText || intl.formatMessage(messages.placeholder);

  const keyBind = data.keyBind ?? "G";
  useKeyPress(
    (event: globalThis.KeyboardEvent) => {
      event.preventDefault();
      if (searchInput.current) {
        searchInput.current.focus();
      }
    },
    [keyBind.toUpperCase(), keyBind.toLowerCase()],
  );

  useEffect(() => {
    setSuggestions(undefined);
    setActive(undefined);
    if (!query || !data.suggestionsEngine) return;

    let current = true;
    const timeout = window.setTimeout(async () => {
      try {
        let results: (string | WikipediaSuggestionResult)[];

        if (data.suggestionsEngine === "wikipedia") {
          const url = `https://en.wikipedia.org/w/rest.php/v1/search/title?q=${encodeURIComponent(query)}&limit=10`;
          results = await getWikipediaSuggestions(query, url);
        } else if (BUILD_TARGET === "web") {
          const url = getSuggestUrl(data.suggestionsEngine);
          if (!url) return;
          results = await getSuggestions(query, url);
        } else {
          const url = getSuggestJsonUrl(data.suggestionsEngine);
          if (!url) return;
          results = await getJsonSuggestions(query, url);
        }

        if (current && searchInput.current?.value === query) {
          const limited = results.slice(0, data.suggestionsQuantity);
          setSuggestions(limited.length ? limited : undefined);
          setActive(undefined);
        }
      } catch {
        if (current) setSuggestions(undefined);
      }
    }, SUGGESTION_DEBOUNCE_MS);

    return () => {
      current = false;
      window.clearTimeout(timeout);
    };
  }, [query, data.suggestionsEngine, data.suggestionsQuantity]);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    previousValue.current = event.target.value;
    setQuery(event.target.value);
  };

  const handleKeyUp = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") setQuery("");

    if (!suggestions?.length) {
      return;
    }

    event.preventDefault();

    switch (event.key) {
      case "ArrowUp": {
        const upTo = !active ? suggestions.length - 1 : active - 1;
        const upSuggestion = suggestions[upTo];
        searchInput.current!.value =
          typeof upSuggestion === "string" ? upSuggestion : upSuggestion.title;
        setActive(upTo);
        break;
      }

      case "ArrowDown": {
        const downTo =
          active === undefined || active === suggestions.length - 1
            ? 0
            : active + 1;
        const downSuggestion = suggestions[downTo];
        searchInput.current!.value =
          typeof downSuggestion === "string"
            ? downSuggestion
            : downSuggestion.title;
        setActive(downTo);
        break;
      }

      case "Escape":
        if (active !== undefined) {
          setActive(undefined);
          searchInput.current!.value = previousValue.current;
        }
        if (suggestions) {
          setSuggestions(undefined);
        }
        break;
    }
  };

  const handleSelect = (suggestion: string | WikipediaSuggestionResult) => {
    if (typeof suggestion === "string") {
      searchInput.current!.value = suggestion;
    } else {
      searchInput.current!.value = suggestion.title;
    }
    search();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    search();
  };

  const search = () => {
    const query = searchInput.current!.value;
    const directUrl = getDirectUrl(query.trim());

    if (directUrl && isSpecialUrl(directUrl) && BUILD_TARGET !== "web") {
      if (BUILD_TARGET === "firefox") {
        alert(intl.formatMessage(messages.firefoxRestriction));
        return;
      }

      if (data.openInNewTab) {
        browser.tabs.create({ url: directUrl });
      } else {
        browser.tabs.update({ url: directUrl });
      }
      return;
    }

    if (
      !directUrl &&
      data.searchEngine === "default" &&
      BUILD_TARGET !== "web" &&
      typeof browser.search?.query === "function"
    ) {
      browser.search.query({
        text: query,
        disposition: data.openInNewTab ? "NEW_TAB" : "CURRENT_TAB",
      });
      return;
    }

    const url =
      directUrl ??
      getSearchUrl(data.searchEngine, data.searchEngineCustom).replace(
        "{searchTerms}",
        encodeURIComponent(query),
      );
    if (data.openInNewTab) {
      window.open(url, "_blank", "noopener,noreferrer");
    } else {
      window.location.assign(url);
    }
  };

  return (
    <form
      className={`Search ${data.style ? `style-${data.style}` : ""}`}
      style={{
        width: data.overrideWidth ? `${data.customWidth || 400}px` : undefined,
      }}
      onSubmit={handleSubmit}
    >
      <input
        autoFocus
        defaultValue=""
        placeholder={placeholder}
        ref={searchInput}
        tabIndex={1}
        type="text"
        onChange={handleChange}
        onKeyUp={handleKeyUp}
      />
      {(data.style === "transparent-rounded" ||
        data.style === "minimal-outlined") && (
        <button className="search-submit" type="submit">
          <Icon name="feather:search" />
        </button>
      )}

      {suggestions && (
        <Suggestions
          active={active}
          setActive={setActive}
          suggestions={suggestions}
          onSelect={handleSelect}
        />
      )}
    </form>
  );
};

export default Search;
