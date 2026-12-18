"use client";
import { Component, type ReactNode } from "react";

/** If what's inside crashes, show `fallback` there and leave the rest of the page working. */
export default class Contained extends Component<{ fallback: ReactNode; children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  render() {
    return this.state.broken ? this.props.fallback : this.props.children;
  }
}
