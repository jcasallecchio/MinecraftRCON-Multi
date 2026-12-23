package br.nom.casallecchio.minechat

import org.junit.Assert.assertEquals
import org.junit.Test

class VolumeTest {
    @Test fun voiceLevelPreservesMuteAndDistance(){
        assertEquals(2.375,playbackGain(2.0,DEFAULT_GAIN,false),0.00001)
        assertEquals(0.0,playbackGain(0.0,4f,true),0.00001)
        assertEquals(0.0,playbackGain(40.0,4f,false),0.00001)
        assertEquals(4.0,playbackGain(0.0,10f,false),0.00001)
    }
    @Test fun configurableRange() {
        assertEquals(.5,volumeAt(50.0,100),.00001)
        assertEquals(0.0,volumeAt(100.0,100),.00001)
        assertEquals(0.0,volumeAt(11.0,10),.00001)
        assertEquals(1.25,playbackGain(50.0,DEFAULT_GAIN,false,100),.00001)
    }
    @Test fun falloffAndBounds() {
        for ((distance, expected) in listOf(-1.0 to 1.0, 0.0 to 1.0, 8.0 to .8, 20.0 to .5, 40.0 to 0.0, 65.0 to 0.0)) {
            assertEquals(expected, volumeAt(distance), .00001)
        }
    }
}
