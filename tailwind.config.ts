import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0b1020",
        steel: "#1b2438",
        mist: "#e7ecf4",
        sand: "#f6f1ea",
        sunrise: "#f5c16c",
        ocean: "#2b6cb0",
        pine: "#1f7a5c",
        ember: "#d97706"
      },
      boxShadow: {
        card: "0 18px 45px -30px rgba(11, 16, 32, 0.55)"
      }
    }
  },
  plugins: []
};

export default config;
