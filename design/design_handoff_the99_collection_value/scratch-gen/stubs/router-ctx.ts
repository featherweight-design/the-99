import * as React from "react";
export const AppRouterContext = React.createContext<any>({ replace() {}, push() {}, refresh() {}, prefetch() {}, back() {} });
export const LayoutRouterContext = React.createContext<any>(null);
export const GlobalLayoutRouterContext = React.createContext<any>(null);
