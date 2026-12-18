import "./Bing.sass";

import { format } from "date-fns";
import { type FC } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { backgroundMessages } from "../../../locales/messages";
import { DebounceInput } from "../../shared";
import { Data, defaultData, Props } from "./types";

const getMaxDate = () => format(new Date(), "yyyy-MM-dd");

const locales = [
  "US/en",
  "CA/en",
  "IT/it",
  "ES/es",
  "FR/fr",
  "DE/de",
  "GB/en",
  "CA/fr",
  "IN/en",
  "CN/zh",
  "JP/ja",
  "BR/pt",
  "ROW/en",
];

function LocaleOption({ locale }: { locale: string }) {
  const intl = useIntl();
  const [region, language] = locale.split("/");
  const name =
    region === "ROW"
      ? intl.formatMessage({
          id: "backgrounds.bing.restOfWorld",
          defaultMessage: "Rest of world",
          description: "Bing wallpaper region for all other countries",
        })
      : intl.formatDisplayName(region, { type: "region" });
  const languageName = intl.formatDisplayName(language, { type: "language" });

  return (
    <option value={locale}>
      {name && languageName ? `${name} (${languageName})` : locale}
    </option>
  );
}

const BingSettings: FC<Props> = ({ data = defaultData, setData }) => (
  <div className="BingSettings">
    <label>
      <FormattedMessage {...backgroundMessages.dateOfPicture} />
      <select
        value={data.date}
        onChange={(event) =>
          setData({ ...data, date: event.target.value as Data["date"] })
        }
      >
        <option value="today">
          <FormattedMessage {...backgroundMessages.today} />
        </option>
        <option value="custom">
          <FormattedMessage {...backgroundMessages.customDate} />
        </option>
      </select>
    </label>

    {data.date === "custom" && (
      <label>
        <FormattedMessage {...backgroundMessages.date} />
        <DebounceInput
          type="date"
          value={data.customDate}
          min="2009-06-03"
          max={getMaxDate()}
          className="date"
          onChange={(value) => setData({ ...data, customDate: value })}
          wait={500}
        />
      </label>
    )}

    <label>
      <FormattedMessage {...backgroundMessages.locale} />
      <select
        value={data.locale}
        onChange={(event) => setData({ ...data, locale: event.target.value })}
      >
        {locales.map((locale) => (
          <LocaleOption key={locale} locale={locale} />
        ))}
      </select>
    </label>

    <label>
      <input
        type="checkbox"
        checked={data.showTitle}
        onChange={(event) =>
          setData({ ...data, showTitle: event.target.checked })
        }
      />
      <FormattedMessage {...backgroundMessages.showTitle} />
    </label>
  </div>
);

export default BingSettings;
