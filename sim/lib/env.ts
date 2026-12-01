// Where the simulation lives and how to get past Access. Values come from the environment.
export const BASE = process.env.SIM_BASE ?? 'https://wsaf-sim.matt-is.gay'
export const accessHeaders = (): Record<string, string> => ({
  'CF-Access-Client-Id': process.env.ACCESS_ID ?? '',
  'CF-Access-Client-Secret': process.env.ACCESS_SECRET ?? '',
})
