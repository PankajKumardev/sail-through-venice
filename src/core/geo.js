/** WGS84 -> local metres around central Venice. x = east, z = south, y = up. Water level is y=0, pavement is y=1.1 */
export const LAT0 = 45.4365, LON0 = 12.3310, KX = 78235, KY = 111140, GROUND = 1.1;
export const toWorld = (lat, lon) => [(lon - LON0) * KX, -(lat - LAT0) * KY];
