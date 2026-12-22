package com.evervictus.gurukulgenius

// Android can report the same validated network repeatedly as its capabilities change.
internal class ReconnectGate<T : Any>(private val kick: () -> Unit) {
  private var active: T? = null

  @Synchronized fun update(network: T, usable: Boolean) {
    if (!usable) {
      if (active == network) active = null
    } else if (network != active) {
      active = network
      kick()
    }
  }
}
