package br.nom.casallecchio.minechat

import android.Manifest
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.*
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.*
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.*
import androidx.compose.ui.text.*
import androidx.compose.ui.text.font.*
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.*
import kotlinx.coroutines.*
import java.text.SimpleDateFormat
import java.util.*

private val bg=Color(0xff101b18)
private val panel=Color(0xff182a23)
private val green=Color(0xffa6df76)
private val ink=Color(0xfff2f7f2)
private val soft=Color(0xffb3c6be)
private val border=Color(0xff365046)
private val coral=Color(0xffffb9aa)
private val shape=RoundedCornerShape(9.dp)
private val palette=darkColorScheme(primary=green,background=bg,surface=bg,onSurface=ink,onPrimary=bg)
private fun stamp(epoch:Long)=if(epoch<=0)"—" else SimpleDateFormat("dd/MM/yy - HH:mm:ss",Locale.getDefault()).format(Date(epoch*1000))

class MainActivity:ComponentActivity(){
    private val voiceUi=VoiceUi()
    override fun onStart(){super.onStart();voiceUi.attach(this)}
    override fun onStop(){voiceUi.detach(this);super.onStop()}
    private var mic by mutableStateOf(false)
    private var notify by mutableStateOf(false)
    private var power by mutableStateOf(false)
    private val api by lazy{ Api(applicationContext) }
    private val request=registerForActivityResult(ActivityResultContracts.RequestPermission()){checkAccess()}
    private fun checkAccess(){
        mic=checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED
        val nm=getSystemService(NotificationManager::class.java)
        notify=nm.areNotificationsEnabled() && nm.getNotificationChannel(VoiceService.CHANNEL)?.importance!=NotificationManager.IMPORTANCE_NONE
        power=getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName)
    }
    override fun onResume(){super.onResume();checkAccess()}
    private fun settings(action:String){
        val app=Uri.parse("package:$packageName")
        val details=Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,app)
        val target=if(action==Settings.ACTION_APPLICATION_DETAILS_SETTINGS)details
            else Intent(action).putExtra(Settings.EXTRA_APP_PACKAGE,packageName)
        runCatching{ startActivity(target) }.onFailure{startActivity(details)}
    }
    private fun ask(permission:String){
        val prefs=getSharedPreferences("permissions",MODE_PRIVATE)
        if(prefs.getBoolean(permission,false) && !shouldShowRequestPermissionRationale(permission))
            settings(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
        else {
            prefs.edit().putBoolean(permission,true).apply()
            request.launch(permission)
        }
    }
    private fun control(action:String,name:String?=null){
        val i=Intent(this,VoiceService::class.java).setAction(action).putExtra("name",name)
        if(action==VoiceService.START)startForegroundService(i) else startService(i)
    }
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        val bars=SystemBarStyle.dark(bg.toArgb())
        enableEdgeToEdge(statusBarStyle=bars,navigationBarStyle=bars)
        checkAccess()
        setContent {MaterialTheme(colorScheme=palette){Screen()}}
    }
    @Composable private fun Screen(){
        val scope=rememberCoroutineScope()
        var setup by rememberSaveable{mutableStateOf(!mic)}
        var profile by remember{mutableStateOf<Profile?>(null)}
        var busy by remember{mutableStateOf(false)}
        var error by remember{mutableStateOf("")}
        var pin by remember{mutableStateOf("")}
        var confirm by remember{mutableStateOf(false)}
        var servers by remember{mutableStateOf(false)}
        var launchError by remember{mutableStateOf("")}
        var checking by remember{mutableStateOf(true)}
        var retry by remember{mutableIntStateOf(0)}
        var release by remember{mutableStateOf<Release?>(null)}
        var updateError by remember{mutableStateOf("")}
        var updating by remember{mutableStateOf(false)}
        LaunchedEffect(Unit){
            try {
                val latest=Updater.latest()
                @Suppress("DEPRECATION")
                val current=packageManager.getPackageInfo(packageName,0).versionCode
                if(latest.code>current)release=latest
            } catch(e:CancellationException){throw e}
            catch(_:Exception){updateError="Não foi possível consultar atualizações."}
        }
        release?.let { r->
            AlertDialog(onDismissRequest={},
                title={Text("Versão desatualizada")},
                text={Text("Instale o MineServ ${r.name} para continuar."+(if(updateError.isNotEmpty()) "\n$updateError" else ""))},
                confirmButton={TextButton(enabled=!updating,onClick={
                    if(!packageManager.canRequestPackageInstalls()){
                        startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:$packageName")))
                    }else{
                        updating=true
                        scope.launch {
                            try {Updater.install(this@MainActivity,Updater.download(this@MainActivity,r))}
                            catch(e:CancellationException){throw e}
                            catch(_:Exception){updateError="Falha no download ou na verificação do APK."}
                            finally {updating=false}
                        }
                    }
                }){Text(if(updating)"Baixando…" else "Atualizar")}})
        }
        val voice by VoiceService.state.collectAsState()
        fun operation(block:suspend ()->Unit){
            busy=true
            error=""
            scope.launch {
                try{block()}catch(e:CancellationException){throw e}
                catch(e:ApiError){error=e.message}
                catch(_:Exception){error="Não foi possível conectar. Confira sua rede e tente novamente."}
                finally {busy=false}
            }
        }
        LaunchedEffect(retry){
            checking=true
            operation {profile=api.status();checking=false}
        }
        LaunchedEffect(voice.profile){voice.profile?.let{profile=it}}
        LaunchedEffect(mic){if(!mic){setup=true;if(voice.running)control(VoiceService.STOP)}}
        val step=if(setup)0 else if(profile==null)1 else 2
        BoxWithConstraints(Modifier.fillMaxSize().background(bg).windowInsetsPadding(WindowInsets.safeDrawing).imePadding(),contentAlignment=Alignment.TopCenter){
            val wide=maxWidth>=700.dp && maxWidth>maxHeight
            val h=maxHeight
            val w=maxWidth
            @Composable fun content(){
                val scroll=key(step){rememberScrollState()}
                Column(Modifier.fillMaxWidth().verticalScroll(scroll).heightIn(min=if(wide)h else (h-heroHeight(w,h)).coerceAtLeast(0.dp))
                    .padding(horizontal=if(w<355.dp)16.dp else 23.dp,vertical=21.dp)){
                    when(step){
                        0->{
                            Heading("01 / PREPARAÇÃO","Antes de jogar")
                            Body("O microfone é necessário para conversar. Os demais ajustes são opcionais.")
                            Spacer(Modifier.height(18.dp))
                            Access("Microfone","Para falar no jogo",mic,"Permitir"){ask(Manifest.permission.RECORD_AUDIO)}
                            Access("Notificações","Controles de voz",notify,"Permitir"){
                                if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)ask(Manifest.permission.POST_NOTIFICATIONS)
                                else settings(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                            }
                            Access("Bateria","Uso sem restrições",power,"Ajustar"){settings(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)}
                            if(!power)Body("Em Bateria, procure MineServ e escolha o uso sem restrições.",13)
                            Spacer(Modifier.weight(1f))
                            Primary("Continuar",mic){setup=false}
                            Body("Você controla quando a voz é ativada.",13,Modifier.align(Alignment.CenterHorizontally).padding(top=12.dp))
                        }
                        1->{
                            Heading("02 / PRIMEIRO ACESSO","Vincule sua Gamertag")
                            if(!checking){
                                Text(buildAnnotatedString {
                                    append("Digite ");withStyle(SpanStyle(color=green,fontWeight=FontWeight.Bold,fontFamily=FontFamily.Monospace)){append("/voz")}
                                    append(" no chat do Minecraft e aguarde a mensagem privada. Depois volte aqui.")
                                },color=soft,fontSize=15.sp,lineHeight=22.sp)
                                Spacer(Modifier.height(25.dp))
                                Text("Código de 10 dígitos",fontSize=14.sp,color=ink,fontWeight=FontWeight.SemiBold)
                                val style=TextStyle(fontFamily=FontFamily.Monospace,fontSize=22.sp,letterSpacing=3.sp,textAlign=androidx.compose.ui.text.style.TextAlign.Center)
                                OutlinedTextField(pin,{pin=it.filter{c->c in '0'..'9'}.take(10);error=""},enabled=!busy,
                                    placeholder={Text("0000000000",modifier=Modifier.fillMaxWidth(),style=style,color=Color(0xff749387))},
                                    textStyle=style,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.NumberPassword),
                                    modifier=Modifier.padding(vertical=9.dp).fillMaxWidth(),singleLine=true,shape=shape,
                                    colors=OutlinedTextFieldDefaults.colors(unfocusedBorderColor=border,unfocusedContainerColor=Color(0xff091411)))
                                Body("O código vale por 5 minutos e só funciona uma vez.",13)
                                Box(Modifier.padding(top=18.dp).fillMaxWidth().clip(shape).background(panel)){
                                    Body("Se o jogo desconectar ao abrir o app, você ainda pode usar o código recebido.",14,Modifier.padding(15.dp))
                                }
                            }
                            Spacer(Modifier.weight(1f))
                            if(error.isNotBlank())Text(error,color=coral,modifier=Modifier.padding(top=12.dp))
                            if(checking)Primary(if(busy)"Verificando…" else "Tentar novamente",!busy){retry++}
                            else Primary(if(busy)"Vinculando…" else "Vincular dispositivo",pin.length==10 && !busy){
                                operation {profile=api.call("bind",org.json.JSONObject().put("code",pin)).profile();pin=""}
                            }
                            TextButton({setup=true},Modifier.align(Alignment.CenterHorizontally)){Text("Revisar permissões",color=soft)}
                        }
                        else->profile?.let{p->
                            Heading("03 / VINCULADO À GAMERTAG",p.name)
                            Body(p.world)
                            Spacer(Modifier.height(17.dp))
                            DateLine("Vinculado em",stamp(p.linked))
                            DateLine("Válido até",if(p.expires<=0)"—" else SimpleDateFormat("dd/MM/yy",Locale.getDefault()).format(Date(p.expires*1000)))
                            val level by VoiceService.level.collectAsState()
                            Row(Modifier.fillMaxWidth().padding(top=14.dp).height(42.dp),
                                verticalAlignment=Alignment.CenterVertically) {
                                val amplitude=if(voice.running && !voice.muted) (level*8).coerceIn(0f,1f) else 0f
                                repeat(25){i->
                                    val wave=(kotlin.math.sin(i*1.7)+1.1).toFloat()/2.1f
                                    Box(Modifier.weight(1f).padding(horizontal=1.dp)
                                        .height((3+36*amplitude*wave).dp).background(if(amplitude>0)green else border))
                                }
                            }
                            voice.nearby.forEach{n->
                                TextButton({control(VoiceService.SILENCE,n.name)}){Text(n.name+" · "+n.distance.toInt()+" blocos"+when{
                                    n.name in voice.ignored->" · silenciado"
                                    !n.connected->" · conectando"
                                    else->""
                                })}
                            }
                            if(voice.running){
                                var gain by remember(voice.gain){mutableFloatStateOf(voice.gain)}
                                Body("Amplificar Volume do Chat · "+String.format(Locale.getDefault(),"%.1f×",gain),14)
                                Slider(value=gain,onValueChange={gain=it},valueRange=0.5f..4f,steps=6,
                                    onValueChangeFinished={
                                        startService(Intent(this@MainActivity,VoiceService::class.java)
                                            .setAction(VoiceService.GAIN).putExtra(VoiceService.GAIN,gain))
                                    })
                            }
                            Spacer(Modifier.weight(1f))
                            if(error.isNotBlank())Text(error,color=coral)
                            if(!voice.running)Primary("Ativar voz",!busy){
                                error=""
                                if(!android.provider.Settings.canDrawOverlays(this@MainActivity)){
                        startActivity(Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION,android.net.Uri.parse("package:$packageName")))
                        error="Permita exibir sobre outros apps e toque em Ativar voz novamente."
                    }else runCatching{control(VoiceService.START)}.onFailure{error="Confira o acesso ao microfone."}
                            } else {
                                Primary("Encerrar Chat",true){control(VoiceService.STOP)}
                            }
                            OutlinedButton({servers=true},Modifier.fillMaxWidth().padding(top=8.dp),
                                shape=shape,border=BorderStroke(1.dp,border),
                                colors=ButtonDefaults.outlinedButtonColors(containerColor=panel,contentColor=ink)){
                                Text("Servidores",fontWeight=FontWeight.SemiBold)
                            }
                            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){
                                TextButton({setup=true}){Text("Permissões",color=soft)}
                                TextButton({confirm=true},enabled=!busy){Text("Desvincular",color=coral)}
                            }
                        }
                    }
                }
            }
            if(wide) Row(Modifier.widthIn(max=980.dp)){
                Box(Modifier.weight(.85f)){Hero(step,h)}
                Box(Modifier.weight(1.15f)){content()}
            }else Column(Modifier.widthIn(max=520.dp)){
                Hero(step,heroHeight(w,h))
                Box(Modifier.weight(1f)){content()}
            }
        }
        if(servers)ServerPickerDialog(
            onDismiss={servers=false},
            onSelect={server->
                val failure=launchMinecraft(this@MainActivity,server)
                if(failure==null)servers=false else launchError=failure
            }
        )
        if(launchError.isNotEmpty())AlertDialog(onDismissRequest={launchError=""},
            containerColor=panel,title={Text("Não foi possível abrir",color=ink)},
            text={Text(launchError,color=soft)},
            confirmButton={TextButton({launchError=""}){Text("Fechar",color=green)}})
        if(confirm)AlertDialog(onDismissRequest={confirm=false},title={Text("Desvincular dispositivo?")},
            text={Text("A voz será encerrada. Para voltar, solicite um novo código com /voz.")},
            confirmButton={TextButton({confirm=false;if(voice.running)control(VoiceService.STOP)
                operation{api.call("forget");profile=null;pin=""}}){Text("Desvincular",color=coral)}},
            dismissButton={TextButton({confirm=false}){Text("Cancelar")}})
    }
}

private fun heroHeight(w:Dp,h:Dp)=minOf(minOf(520.dp,w)/2.15f,h*.27f)
@Composable private fun Hero(step:Int,h:Dp){
    Box(Modifier.fillMaxWidth().height(h)){
        Image(imageResourceCompat(listOf(R.drawable.land0,R.drawable.land1,R.drawable.land2)[step]),null,
            modifier=Modifier.fillMaxSize(),contentScale=ContentScale.Crop,filterQuality=FilterQuality.None)
        Row(Modifier.padding(horizontal=20.dp,vertical=16.dp),verticalAlignment=Alignment.CenterVertically){
            Image(painterResource(R.drawable.minechat),null,modifier=Modifier.size(38.dp))
            Text("Mine",fontFamily=FontFamily.Monospace,color=ink,fontSize=21.sp,fontWeight=FontWeight.Bold,modifier=Modifier.padding(start=10.dp))
            Text("Serv",fontFamily=FontFamily.Monospace,color=green,fontSize=21.sp,fontWeight=FontWeight.Bold)
        }
    }
}
@Composable private fun imageResourceCompat(id:Int)=ImageBitmap.imageResource(id)
@Composable private fun Heading(label:String,title:String){
    Text("▪  "+label,color=green,fontFamily=FontFamily.Monospace,fontSize=12.sp,letterSpacing=1.sp,fontWeight=FontWeight.Bold)
    Text(title,Modifier.padding(top=9.dp,bottom=7.dp),color=ink,fontSize=25.sp,fontWeight=FontWeight.Bold,lineHeight=31.sp)
}
@Composable private fun Body(s:String,size:Int=15,m:Modifier=Modifier){Text(s,m,color=soft,fontSize=size.sp,lineHeight=(size+6).sp)}
@Composable private fun DateLine(label:String,date:String){
    Row(Modifier.fillMaxWidth().padding(vertical=5.dp),horizontalArrangement=Arrangement.SpaceBetween){
        Body(label,14);Text(date,color=ink,fontSize=14.sp)
    }
}
@Composable private fun Access(name:String,info:String,ok:Boolean,action:String,click:()->Unit){
    HorizontalDivider(color=border)
    Row(Modifier.fillMaxWidth().heightIn(min=76.dp),verticalAlignment=Alignment.CenterVertically){
        Checkbox(ok,null,colors=CheckboxDefaults.colors(checkedColor=green,checkmarkColor=bg,uncheckedColor=soft))
        Column(Modifier.weight(1f).padding(horizontal=10.dp)){
            Text(name,color=ink,fontWeight=FontWeight.SemiBold,fontSize=15.sp)
            Body(info,13)
        }
        if(ok)Body(if(name=="Bateria")"Ajustada" else "Permitido",13)
        else OutlinedButton(click,shape=shape,contentPadding=PaddingValues(horizontal=11.dp),border=BorderStroke(1.dp,border),colors=ButtonDefaults.outlinedButtonColors(containerColor=panel)){Text(action,fontSize=13.sp)}
    }
}
@Composable private fun Primary(label:String,enabled:Boolean=true,click:()->Unit){
    Box(Modifier.padding(top=18.dp).fillMaxWidth().clip(shape).background(if(enabled)Color(0xff619547) else border)
        .clickable(enabled=enabled,role=androidx.compose.ui.semantics.Role.Button,onClick=click).padding(bottom=5.dp)){
        Box(Modifier.fillMaxWidth().heightIn(min=49.dp).background(if(enabled)green else Color(0xff53764a),shape).padding(10.dp),contentAlignment=Alignment.Center){
            Text(label,color=bg,fontWeight=FontWeight.Bold,fontSize=16.sp)
        }
    }
}

@Composable internal fun ServerPickerDialog(onDismiss:()->Unit,onSelect:(GameServer)->Unit){
    AlertDialog(onDismissRequest=onDismiss,containerColor=panel,
        title={Text("Servidores",color=ink,fontWeight=FontWeight.Bold)},
        text={
            Column(verticalArrangement=Arrangement.spacedBy(9.dp)){
                GameServers.all.forEach{server->
                    OutlinedButton({onSelect(server)},Modifier.fillMaxWidth(),shape=shape,
                        border=BorderStroke(1.dp,border),
                        colors=ButtonDefaults.outlinedButtonColors(containerColor=bg,contentColor=ink)){
                        Text(server.name,fontWeight=FontWeight.SemiBold)
                    }
                }
            }
        },
        confirmButton={TextButton(onDismiss){Text("Fechar",color=green)}})
}
