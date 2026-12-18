import { API } from "../../types";
import { IpData } from "./types";

export async function getIpInfo(loader: API["loader"]): Promise<IpData> {
  loader.push();

  const primary = fetch("https://www.gogeoip.com/json/?user")
    .then((res) => {
      if (!res.ok) {
        throw new Error(`gogeoip.com failed: ${res.status}`);
      }

      return res.json();
    })
    .then((data) => ({
      ip: data.network.ip,
      city: data.location.city,
      country: data.location.country.name,
      region: data.location.region_name,
    }))
    .catch(() =>
      fetch("https://ipinfo.io/json?inc=ip,city,country,region")
        .then((res) => {
          if (!res.ok) {
            throw new Error(`ipinfo.io failed: ${res.status}`);
          }
          return res.json();
        })
        .catch(async () => {
          const res = await fetch("https://ipwho.is");
          if (!res.ok) throw new Error(`ipwho.is failed: ${res.status}`);
          return res.json();
        }),
    );

  const data = await primary.finally(() => loader.pop());
  if (typeof data?.ip !== "string" || !data.ip)
    throw new Error("Invalid IP lookup response");

  return {
    ip: data.ip,
    city: data.city || data.region || "",
    country: data.country,
  };
}
