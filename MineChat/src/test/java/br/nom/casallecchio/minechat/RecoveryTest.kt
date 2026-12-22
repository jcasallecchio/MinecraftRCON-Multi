package br.nom.casallecchio.minechat

import org.junit.*
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[29])
class RecoveryTest {
    @Test fun onlyRecentActiveSessionAndNeverLoseMute(){
        val ctx=RuntimeEnvironment.getApplication()
        val recovery=VoiceRecovery(ctx)
        Assert.assertNull(recovery.restore(100))
        val active=VoiceState(running=true,muted=true,ignored=setOf("Test"))
        recovery.save(active,1000)
        val fresh=VoiceRecovery(ctx)
        val state=fresh.restore(69000)!!
        Assert.assertTrue(state.muted)
        Assert.assertEquals(active.ignored,state.ignored)
        Assert.assertNull(fresh.restore(900))
        Assert.assertNull(fresh.restore(181001))
        fresh.clear()
        Assert.assertNull(VoiceRecovery(ctx).restore(70000))
    }
}
