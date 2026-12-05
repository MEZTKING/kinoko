import Svg, { Circle, Path } from "react-native-svg";

type P = { size?: number; color: string; filled?: boolean };
const base = (size = 22) => ({ width: size, height: size, viewBox: "0 0 24 24" });
const st = (color: string) => ({ stroke: color, strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" });

export const Compass = ({ size, color }: P) => (<Svg {...base(size)}><Circle cx="12" cy="12" r="8.5" {...st(color)} /><Path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" {...st(color)} /></Svg>);
export const Search = ({ size, color }: P) => (<Svg {...base(size)}><Circle cx="11" cy="11" r="7" {...st(color)} /><Path d="m20 20-3.5-3.5" {...st(color)} /></Svg>);
export const Stack = ({ size, color }: P) => (<Svg {...base(size)}><Path d="M4 7h16M4 12h16M4 17h10" {...st(color)} /></Svg>);
export const Book = ({ size, color }: P) => (<Svg {...base(size)}><Path d="M5 4.5h11a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3V4.5ZM5 17a3 3 0 0 1 3-3h11" {...st(color)} /></Svg>);
export const User = ({ size, color }: P) => (<Svg {...base(size)}><Circle cx="12" cy="8.5" r="3.8" {...st(color)} /><Path d="M4.5 20c1.2-3.6 4-5.3 7.5-5.3s6.3 1.7 7.5 5.3" {...st(color)} /></Svg>);
export const Heart = ({ size, color, filled }: P) => (<Svg {...base(size)}><Path d="M12 20s-7.5-4.6-9.2-9.3C1.6 7.4 3.8 4.5 7 4.5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.2 0 5.4 2.9 4.2 6.2C19.5 15.4 12 20 12 20Z" {...st(color)} fill={filled ? color : "none"} /></Svg>);
export const Eye = ({ size, color }: P) => (<Svg {...base(size)}><Path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" {...st(color)} /><Circle cx="12" cy="12" r="3" {...st(color)} /></Svg>);
export const Clock = ({ size, color }: P) => (<Svg {...base(size)}><Circle cx="12" cy="12" r="8.5" {...st(color)} /><Path d="M12 7.5V12l3 2" {...st(color)} /></Svg>);
export const Plus = ({ size, color }: P) => (<Svg {...base(size)}><Path d="M12 5v14M5 12h14" {...st(color)} /></Svg>);
export const Minus = ({ size, color }: P) => (<Svg {...base(size)}><Path d="M5 12h14" {...st(color)} /></Svg>);
export const Repeat = ({ size, color }: P) => (<Svg {...base(size)}><Path d="M4 11V9a3 3 0 0 1 3-3h12l-3-3M20 13v2a3 3 0 0 1-3 3H5l3 3" {...st(color)} /></Svg>);
