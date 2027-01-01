import "./Joke.sass";

import { type FC, useEffect, useState } from "react";

import { db } from "../../../db/state";
import { useCachedEffect, useKeyPress } from "../../../hooks";
import { useValue } from "../../../lib/db/react";
import { getJoke } from "./api";
import {
  defaultData,
  isJokeError,
  isSingleJoke,
  isTwoPartJoke,
  Props,
  TwoPartJokeAPIResponse,
} from "./types";

const Joke: FC<Props> = (props) => {
  const { cache, data = defaultData } = props;
  const locale = useValue(db, "locale");

  const [lang] = locale.split("-");
  const language = ["cs", "de", "en", "es", "fr", "pt"].includes(lang)
    ? lang
    : "en";
  useCachedEffect(
    props,
    async (signal) => {
      const load = () => getJoke(data.categories, language, signal);
      const joke = await load();
      if (isJokeError(joke)) return joke;
      const preview = isTwoPartJoke(joke) ? joke.setup : joke.joke;
      return preview.length > data.maxPreviewLength ? load() : joke;
    },
    data.timeout,
    [data.categories, language, data.maxPreviewLength],
  );

  if (!cache) {
    return null;
  }

  if (isJokeError(cache)) {
    return (
      <>
        {cache.causedBy.map((errorMessage, index) => {
          return <p key={index}>{errorMessage}</p>;
        })}
      </>
    );
  }

  return (
    <div className="joke-container">
      {isSingleJoke(cache) && <h5>{cache.joke}</h5>}

      {isTwoPartJoke(cache) && (
        <TwoPartJoke joke={cache} keyBind={data.keyBind} />
      )}
    </div>
  );
};

const TwoPartJoke: FC<{
  joke: TwoPartJokeAPIResponse;
  keyBind?: string;
}> = ({ joke, keyBind = "J" }) => {
  const isJokeAQuestion = joke.setup.slice(-1) === "?";
  const [showAnswer, setShowAnswer] = useState(false);

  useEffect(() => {
    setShowAnswer(false);
  }, [joke]);

  useKeyPress(
    (event: KeyboardEvent) => {
      if (isJokeAQuestion) {
        event.preventDefault();
        setShowAnswer(!showAnswer);
      }
    },
    [keyBind.toUpperCase(), keyBind.toLowerCase()],
  );

  if (!isJokeAQuestion) {
    return (
      <>
        <h5>{joke.setup}</h5>
        <h5>{joke.delivery}</h5>
      </>
    );
  }

  return (
    <>
      <h5
        className="question-joke-setup"
        onClick={() => setShowAnswer(!showAnswer)}
      >
        {joke.setup}
      </h5>
      {showAnswer && (
        <h5 className="question-joke-delivery">{joke.delivery}</h5>
      )}
    </>
  );
};

export default Joke;
