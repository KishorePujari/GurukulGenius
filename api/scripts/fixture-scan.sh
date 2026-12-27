#!/bin/sh
# Test-only streaming scanner fixture, never packaged for deployment.
test "$NODE_ENV" = test && test -n "$RELEASE_FIXTURE" || exit 2
if grep -a -q 'GG_TEST_REJECT' ; then exit 1; fi
exit 0
