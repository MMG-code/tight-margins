declare module "*.css";
declare module "*.json" {
  const value: unknown;
  export default value;
}
declare module "*?raw" {
  const value: string;
  export default value;
}
declare module "*.webp" {
  const src: string;
  export default src;
}
