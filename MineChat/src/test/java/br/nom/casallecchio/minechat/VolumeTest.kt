package br.nom.casallecchio.minechat

import org.junit.Assert.assertEquals
import org.junit.Test

class VolumeTest {
    @Test fun falloffAndBounds() {
        for ((distance, expected) in listOf(-1.0 to 1.0, 0.0 to 1.0, 8.0 to .8, 20.0 to .5, 40.0 to 0.0, 65.0 to 0.0)) {
            assertEquals(expected, volumeAt(distance), .00001)
        }
    }
}
