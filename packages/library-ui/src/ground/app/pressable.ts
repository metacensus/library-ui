import { useInsertionEffect } from 'react'

/** React Aria's `usePress` injects an inline `<style>` unless an element holds
 *  this id. An inert `<template>` takes it before any pressable's effect runs,
 *  so a strict `style-src` has nothing to refuse; styles.css carries the rule.
 *  It covers the main `document` only. */
const PRESSABLE_STYLE = 'react-aria-pressable-style'

export function usePressableStyle() {
  useInsertionEffect(() => {
    if (document.getElementById(PRESSABLE_STYLE)) return
    const held = document.createElement('template')
    held.id = PRESSABLE_STYLE
    document.head.append(held)
  }, [])
}
