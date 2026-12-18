import "./Nba.sass";

import { type FC, useLayoutEffect, useRef } from "react";
import { FormattedMessage, type MessageDescriptor, useIntl } from "react-intl";

import { db } from "../../../db/state";
import { useCachedEffect } from "../../../hooks";
import { useValue } from "../../../lib/db/react";
import { MINUTES, SECONDS } from "../../../utils";
import { getCurrentGames } from "./api";
import { getPeriod } from "./getPeriod";
import { messages } from "./messages";
import { defaultData, Game, Props } from "./types";

function isInProgress({ phase }: Game) {
  return phase === "live" || phase === "halftime" || phase === "endOfPeriod";
}

const NbaGame: FC<{
  game: Game;
  displayLogo: boolean;
  timeZone: string | null;
}> = ({ game, displayLogo, timeZone }) => {
  const intl = useIntl();
  return (
    <div className="nba-game">
      <div className="period">{getPeriod(game, timeZone, intl)}</div>
      <div>
        {displayLogo && game.home.logo && (
          <img className="icon" src={game.home.logo} alt="" />
        )}
      </div>
      <span className="teams">
        {game.home.abbreviation} - {game.away.abbreviation}
      </span>
      <div>
        {displayLogo && game.away.logo && (
          <img className="icon" src={game.away.logo} alt="" />
        )}
      </div>
      <div className="score">
        {isInProgress(game) || game.phase === "final" ? (
          <span>
            {game.home.score} {game.away.score}
          </span>
        ) : null}
      </div>
    </div>
  );
};

const Nba: FC<Props> = (props) => {
  const { cache, data = defaultData } = props;
  const timeZone = useValue(db, "timeZone");
  const listRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const list = listRef.current!;
    const update = () => {
      const { scrollTop, scrollHeight, clientHeight } = list;
      list.classList.toggle("fade-top", scrollTop > 1);
      list.classList.toggle(
        "fade-bottom",
        scrollHeight - clientHeight - scrollTop > 1,
      );
    };
    const observer = new ResizeObserver(update);
    observer.observe(list);
    observer.observe(list.firstElementChild!);
    list.addEventListener("scroll", update);
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", update);
    };
  }, []);

  const { teams, onlyLive } = data;
  const games = (cache?.games ?? []).filter(
    (game) =>
      (!teams.length ||
        teams.includes(game.home.id) ||
        teams.includes(game.away.id)) &&
      (!onlyLive || isInProgress(game)),
  );
  const live = games.some(isInProgress);

  const { error } = useCachedEffect(
    props,
    getCurrentGames,
    live ? 15 * SECONDS : MINUTES,
  );

  let content;
  if (error) {
    content = <FormattedMessage {...messages.loadFailed} />;
  } else if (games.length) {
    content = games.map((game) => (
      <NbaGame
        key={game.id}
        game={game}
        displayLogo={data.displayLogo}
        timeZone={timeZone}
      />
    ));
  } else if (cache) {
    let message: MessageDescriptor = messages.noGames;
    if (cache.games.length && teams.length) {
      message = onlyLive ? messages.noLiveTeamGames : messages.noTeamGames;
    } else if (cache.games.length && onlyLive) {
      message = messages.noLiveGames;
    }
    content = <FormattedMessage {...message} />;
  }

  return (
    <div className="nba-container" ref={listRef}>
      <div>{content}</div>
    </div>
  );
};

export default Nba;
