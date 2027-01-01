import { FC } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { pluginMessages } from "../../../locales/messages";
import LocationInput from "./LocationInput";
import { defaultData, Props } from "./types";

const WeatherSettings: FC<Props> = ({ data = defaultData, setData }) => {
  const intl = useIntl();
  return (
    <div className="WeatherSettings">
      <LocationInput
        latitude={data.latitude}
        longitude={data.longitude}
        onChange={(location) => setData({ ...data, ...location })}
      />

      <label>
        <input
          type="checkbox"
          checked={data.autoUpdate || false}
          onChange={(event) =>
            setData({ ...data, autoUpdate: event.target.checked })
          }
        />
        <FormattedMessage
          id="plugins.weather.autoUpdate"
          defaultMessage="Follow location"
          description="Follow location automatically title"
        />
      </label>

      {data.latitude != null && data.longitude != null && (
        <>
          <label>
            <FormattedMessage
              id="plugins.weather.locationName"
              defaultMessage="Location display name"
              description="Location name title"
            />

            <input
              type="text"
              value={data.name || ""}
              placeholder={intl.formatMessage(pluginMessages.namePlaceholder)}
              onChange={(event) =>
                setData({ ...data, name: event.target.value || undefined })
              }
            />
          </label>

          <hr />

          <label>
            <input
              type="checkbox"
              checked={data.showSummary}
              onChange={(event) =>
                setData({ ...data, showSummary: event.target.checked })
              }
            />
            <FormattedMessage
              id="plugins.weather.showSummary"
              defaultMessage="Show summary"
              description="Show weather summary title"
            />
          </label>

          {data.showSummary && (
            <div style={{ marginLeft: "1em" }}>
              <label>
                <input
                  type="checkbox"
                  checked={data.showCity}
                  onChange={(event) =>
                    setData({ ...data, showCity: event.target.checked })
                  }
                />
                <FormattedMessage
                  id="plugins.weather.showCity"
                  defaultMessage="Show city display name"
                  description="Show city display name title"
                />
              </label>
            </div>
          )}

          <label>
            <input
              type="checkbox"
              checked={data.showDetails}
              onChange={(event) =>
                setData({ ...data, showDetails: event.target.checked })
              }
            />
            <FormattedMessage
              id="plugins.weather.showDetails"
              defaultMessage="Show extended details"
              description="Show extended details title"
            />
          </label>

          <label>
            <input
              type="checkbox"
              checked={data.showForecast}
              onChange={(event) =>
                setData({ ...data, showForecast: event.target.checked })
              }
            />
            <FormattedMessage
              id="plugins.weather.showForecast"
              defaultMessage="Show 5-day forecast"
              description="Show 5-day forecast title"
            />
          </label>

          <label>
            <input
              type="radio"
              checked={data.units === "si"}
              onChange={() => setData({ ...data, units: "si" })}
            />
            <FormattedMessage
              id="plugins.weather.metricUnits"
              defaultMessage="Metric units"
              description="Metric units title"
            />
          </label>

          <label>
            <input
              type="radio"
              checked={data.units === "us"}
              onChange={() => setData({ ...data, units: "us" })}
            />
            <FormattedMessage
              id="plugins.weather.imperialUnits"
              defaultMessage="Imperial units"
              description="Imperial units title"
            />
          </label>

          <p>
            <a
              href="https://open-meteo.com/"
              rel="noopener noreferrer"
              target="_blank"
            >
              <FormattedMessage
                id="plugins.weather.dataBy"
                defaultMessage="Weather data by Open-Meteo.com"
                description="Weather data title"
              />
            </a>
          </p>
        </>
      )}
    </div>
  );
};

export default WeatherSettings;
