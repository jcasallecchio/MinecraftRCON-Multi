package br.nom.casallecchio.minechat

import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.net.URL
import java.security.MessageDigest
import javax.net.ssl.HttpsURLConnection

data class Release(val code:Int,val name:String,val sha256:String)
object Updater {
    private val base="https://app.jose.casallecchio.nom.br/minedev/${BuildConfig.UPDATE_CHANNEL}/"
    private fun connection(path:String):HttpsURLConnection =
        (URL(base+path).openConnection() as HttpsURLConnection).apply {
            instanceFollowRedirects=false
            connectTimeout=10000
            readTimeout=30000
            useCaches=false
            check(responseCode==200) {"Servidor de atualização indisponível."}
        }
    suspend fun latest():Release=withContext(Dispatchers.IO){
        val c=connection("version.json")
        try {
            val raw=c.inputStream.use { it.readBytes() }
            require(raw.size<=4096)
            val j=JSONObject(String(raw,Charsets.UTF_8))
            Release(j.getInt("versionCode"),j.getString("versionName"),j.getString("sha256")).also {
                require(it.code>0 && it.sha256.matches(Regex("[a-f0-9]{64}")))
            }
        } finally {c.disconnect()}
    }
    @Suppress("DEPRECATION")
    suspend fun download(context:Context, release:Release):File=withContext(Dispatchers.IO){
        val dir=File(context.cacheDir,"updates").apply{mkdirs()}
        val temp=File(dir,"download.apk")
        val apk=File(dir,"minechat.apk")
        val c=connection("minechat-${release.code}-${release.sha256}.apk")
        try {
            val digest=MessageDigest.getInstance("SHA-256")
            var total=0L
            c.inputStream.use { input -> temp.outputStream().use { out ->
                val buffer=ByteArray(65536)
                while(true){
                    val n=input.read(buffer)
                    if(n<0)break
                    total+=n
                    require(total<=200L*1024*1024)
                    digest.update(buffer,0,n)
                    out.write(buffer,0,n)
                }
            } }
            require(digest.digest().joinToString(""){"%02x".format(it)}==release.sha256)
            val pm=context.packageManager
            val archive=pm.getPackageArchiveInfo(temp.absolutePath,android.content.pm.PackageManager.GET_SIGNING_CERTIFICATES)
                ?: error("APK inválido")
            val installed=pm.getPackageInfo(context.packageName,android.content.pm.PackageManager.GET_SIGNING_CERTIFICATES)
            require(archive.packageName==context.packageName && archive.longVersionCode==release.code.toLong())
            require(archive.signingInfo!!.apkContentsSigners.map{it.toCharsString()}.toSet()==
                installed.signingInfo!!.apkContentsSigners.map{it.toCharsString()}.toSet())
            if(apk.exists()) require(apk.delete())
            require(temp.renameTo(apk))
            apk
        } finally {c.disconnect();temp.delete()}
    }
    fun install(context:Context,apk:File){
        val uri=FileProvider.getUriForFile(context,context.packageName+".updates",apk)
        context.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
