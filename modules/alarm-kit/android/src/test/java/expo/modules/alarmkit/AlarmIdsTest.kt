package expo.modules.alarmkit

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Same vectors as `__tests__/alarm-id.test.ts` (request code derivation). */
class AlarmIdsTest {
  @Test
  fun pinnedVectors() {
    assertEquals(1563463810, AlarmIds.requestCode("r1@1733990400000"))
    assertEquals(297614976, AlarmIds.requestCode("Ωμέγα@1"))
    assertEquals(897146030, AlarmIds.requestCode("r1@1733990460000"))
  }

  @Test
  fun nonNegativeAndPerOccurrence() {
    for (i in 0 until 500) {
      assertTrue(AlarmIds.requestCode("r$i@${i * 60000L}") >= 0)
    }
    assertNotEquals(AlarmIds.requestCode("r1@1"), AlarmIds.requestCode("r1@2"))
  }
}
