package com.evervictus.gurukulgenius

// Android can report the same validated network repeatedly as its capabilities change.
internal class ReconnectGate<T : Any>(private val kick: () -> Unit) {
  private var active: T? = null
  private var blocked: T? = null

  @Synchronized fun blocked(network: T, value: Boolean) {
    if (value) {
      blocked = network
    } else if (blocked == network) {
      blocked = null
      if (active == network) kick()
    }
  }

  @Synchronized fun lost(network: T) {
    if (blocked == network) blocked = null
    if (active == network) active = null
  }

  @Synchronized fun update(network: T, usable: Boolean) {
    if (!usable) {
      if (active == network) active = null
    } else if (network != active) {
      active = network
      if (blocked != network) kick()
    }
  }
}
