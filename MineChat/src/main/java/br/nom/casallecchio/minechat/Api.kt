package br.nom.casallecchio.minechat

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONObject
import java.net.URL
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.net.ssl.HttpsURLConnection

data class Profile(val name:String,val world:String,val linked:Long,val expires:Long):java.io.Serializable
class ApiError(val status:Int, override val message:String):Exception(message)
fun JSONObject.profile()=Profile(getString("name"),getString("world"),optLong("linked"),getLong("expires"))

private class DeviceStore(context: Context) {
    // The UI is the only writer. Avoid stale SharedPreferences in a cached voice process.
    private val file=android.util.AtomicFile(java.io.File(context.noBackupFilesDir,"voice-device"))
    private val prefs=context.getSharedPreferences("device",Context.MODE_PRIVATE)
    private val alias="MineChatDevice"
    private fun key():SecretKey {
        val ks=KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        return ks.getKey(alias,null) as? SecretKey ?: KeyGenerator.getInstance("AES","AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes("GCM").setEncryptionPaddings("NoPadding").build())
            generateKey()
        }
    }
    fun read():String? {
        val data=try { String(file.readFully(),Charsets.US_ASCII) }
            catch(_:java.io.FileNotFoundException){prefs.getString("id",null) ?: return null}
        if(data.isEmpty())return null
        val b=Base64.decode(data,Base64.NO_WRAP)
        val c=Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,b.copyOfRange(0,12)))
        return String(c.doFinal(b,12,b.size-12),Charsets.UTF_8)
    }
    fun save(token:String?) {
        val encoded=if(token==null) byteArrayOf() else {
            val c=Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.ENCRYPT_MODE,key())
            Base64.encode(c.iv+c.doFinal(token.toByteArray()),Base64.NO_WRAP)
        }
        val stream=file.startWrite()
        try { stream.write(encoded);file.finishWrite(stream) }
        catch(e:Exception){file.failWrite(stream);throw e}
        check(prefs.edit().clear().commit())
    }
}

class Api(context:Context) {
    private val vault=DeviceStore(context.applicationContext)
    private val lock=Mutex()
    private var session=""
    private var csrf=""
    private var device:String?=null
    private val base="https://app.jose.casallecchio.nom.br/minedev/voice_api.php"
    private val deviceName="__Host-MineDevVoice"
    private fun http(body:JSONObject?):JSONObject {
        val c=URL(if(body==null) "$base?action=session" else base).openConnection() as HttpsURLConnection
        try {
            c.instanceFollowRedirects=false
            c.useCaches=false
            c.connectTimeout=6000
            c.readTimeout=15000
            c.setRequestProperty("Accept","application/json")
            c.setRequestProperty("Cookie",listOfNotNull(session.takeIf{it.isNotEmpty()}?.let{"MINEDSESSID=$it"},
                device?.let{"$deviceName=$it"}).joinToString("; "))
            if(body!=null) {
                c.requestMethod="POST"
                c.doOutput=true
                c.setRequestProperty("Content-Type","application/json")
                val bytes=body.put("csrf",csrf).toString().toByteArray()
                c.setFixedLengthStreamingMode(bytes.size)
                c.outputStream.use{it.write(bytes)}
            }
            val status=c.responseCode
            val raw=(if(status in 200..299)c.inputStream else c.errorStream)?.bufferedReader()?.use{it.readText()}
            val data=runCatching{JSONObject(raw.orEmpty())}.getOrElse{throw ApiError(503,"Sem resposta do servidor de voz.")}
            var issued:String?=null
            c.headerFields.forEach { (k,values)-> if(k.equals("Set-Cookie",true)) values.forEach {
                val pair=it.substringBefore(';')
                val value=pair.substringAfter('=')
                when(pair.substringBefore('=')){
                    "MINEDSESSID" -> session=value
                    deviceName -> if(value.matches(Regex("[a-f0-9]{64}"))) issued=value
                }
            } }
            if(status !in 200..299){
                if(data.optString("error").startsWith("Sessão inválida")){csrf="";session="";throw ApiError(401,"Sessão expirada.")}
                throw ApiError(if(data.optBoolean("expired"))401 else status,data.optString("error","Falha na conexão."))
            }
            when(body?.optString("action")){
                "bind" -> { device=checkNotNull(issued); vault.save(device) }
                "forget" -> { vault.save(null); device=null; session=""; csrf="" }
            }
            return data
        } finally { c.disconnect() }
    }
    suspend fun call(action:String,args:JSONObject=JSONObject()):JSONObject=withContext(Dispatchers.IO){
        lock.withLock {
            if(device==null) device=vault.read()
            if(csrf.isEmpty()) csrf=http(null).getString("csrf")
            try{http(args.put("action",action))}catch(e:ApiError){
                if(e.status!=401 || csrf.isNotEmpty() || action in listOf("poll","signal","leave"))throw e
                csrf=http(null).getString("csrf")
                http(args)
            }
        }
    }
    suspend fun status():Profile? {
        if(withContext(Dispatchers.IO){vault.read()}==null)return null
        val data=call("device-status")
        return if(data.isNull("name"))null else data.profile()
    }
}
