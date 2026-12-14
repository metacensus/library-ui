import { useInsertionEffect } from 'react'

/** The id React Aria's `usePress` gives the inline `<style>` it injects,
 *  unless an element already holds it. */
const PRESSABLE_STYLE = 'react-aria-pressable-style'

/** Holds React Aria's pressable style id with an inert `<template>` before
 *  any pressable's effect runs, so `usePress` injects no inline style for a
 *  strict `style-src` to refuse; styles.css carries its rule instead. Every
 *  component built on React Aria calls it. */
export function usePressableStyle() {
  useInsertionEffect(() => {
    if (document.getElementById(PRESSABLE_STYLE)) return
    const held = document.createElement('template')
    held.id = PRESSABLE_STYLE
    document.head.append(held)
  }, [])
}
