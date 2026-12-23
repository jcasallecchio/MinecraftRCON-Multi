using System;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Net;
using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("MineChat Desktop")]
[assembly: AssemblyProduct("MineChat")]
[assembly: AssemblyCompany("MineChat")]
[assembly: AssemblyDescription("Chat de voz por proximidade")]
[assembly: AssemblyVersion("1.0.3.0")]
[assembly: AssemblyFileVersion("1.0.3.0")]

internal static class Program {
    internal const string Version = "1.0.3";
    internal const string Root = "https://app.jose.casallecchio.nom.br/minedev/";
    internal static readonly string Data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MineChatDesktop");
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern bool SetDllDirectory(string path);
    [STAThread] static void Main(string[] args) {
        if(args.Length==2 && args[0]=="--wait-for-exit"){
            int pid;
            if(int.TryParse(args[1],out pid))try{Process.GetProcessById(pid).WaitForExit(15000);}catch(ArgumentException){}
        }
        bool first;
        using (var mutex = new System.Threading.Mutex(true, "Local\\MineChatDesktop", out first)) {
            if (!first) { MessageBox.Show("MineChat já está aberto. Confira a bandeja do Windows."); return; }
            try {
                Directory.CreateDirectory(Data);
                string runtime = Path.Combine(Data, "sdk-" + Version);
                Directory.CreateDirectory(runtime);
                foreach (string name in new [] {"Microsoft.Web.WebView2.Core.dll","Microsoft.Web.WebView2.WinForms.dll","WebView2Loader.dll"}) {
                    using (var input = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
                    using (var output = File.Create(Path.Combine(runtime,name))) input.CopyTo(output);
                }
                SetDllDirectory(runtime);
                AppDomain.CurrentDomain.AssemblyResolve += (sender,assemblyArgs) => {
                    string name= new AssemblyName(assemblyArgs.Name).Name;
                    return name.StartsWith("Microsoft.Web.WebView2.",StringComparison.Ordinal) ? Assembly.LoadFrom(Path.Combine(runtime,name+".dll")) : null;
                };
                Run();
            } catch (Exception e) { MessageBox.Show(e.Message,"MineChat"); }
        }
    }
    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    static void Run() {
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new DesktopForm());
    }
}

internal sealed class DesktopForm : Form {
    readonly WebView2 web = new WebView2();
    readonly NotifyIcon tray = new NotifyIcon();
    readonly Timer keys = new Timer { Interval = 40 };
    bool ptt, previous, exiting, checking;
    const int Hotkey = 101;
    [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h,int id,uint modifiers,uint key);
    [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr h,int id);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    public DesktopForm() {
        Text="MineChat Desktop"; Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        MinimumSize=new Size(680,490); Size=new Size(830,500); StartPosition=FormStartPosition.CenterScreen;
        web.Dock=DockStyle.Fill; Controls.Add(web);
        tray.Icon=Icon; tray.Text="MineChat Desktop"; tray.Visible=true;
        var menu=new ContextMenuStrip();
        menu.Items.Add("Abrir MineChat",null,(s,e)=>RestoreWindow());
        menu.Items.Add("Silenciar / reativar",null,(s,e)=>Send("mute"));
        var auto = new ToolStripMenuItem("Iniciar com Windows") { CheckOnClick=true };
        using (var reg=Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run")) auto.Checked=reg!=null && reg.GetValue("MineChatDesktop")!=null;
        auto.CheckedChanged+=(s,e)=>{using(var reg=Microsoft.Win32.Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run")) {if(auto.Checked) reg.SetValue("MineChatDesktop","\""+Application.ExecutablePath+"\""); else reg.DeleteValue("MineChatDesktop",false);}};
        menu.Items.Add(auto);
        menu.Items.Add("Sair",null,(s,e)=>{exiting=true;Close();});
        tray.ContextMenuStrip=menu; tray.DoubleClick+=(s,e)=>RestoreWindow();
        Resize+=(s,e)=>{if(WindowState==FormWindowState.Minimized) Hide();};
        FormClosing+=(s,e)=>{if(!exiting && e.CloseReason==CloseReason.UserClosing){e.Cancel=true;Hide();}else{keys.Stop();tray.Visible=false;UnregisterHotKey(Handle,Hotkey);}};
        keys.Tick+=(s,e)=>{bool down=ptt && (GetAsyncKeyState((int)Keys.F8)&0x8000)!=0;if(down!=previous){previous=down;Send(down?"ptt-down":"ptt-up");}};
        Shown+=async (s,e)=> {
            try {
                var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Program.Data,"profile"));
                await web.EnsureCoreWebView2Async(env);
                var core=web.CoreWebView2;
                core.Settings.AreDevToolsEnabled=false;
                core.Settings.AreDefaultContextMenusEnabled=false;
                core.NavigationStarting+=(o,a)=>{if(!Allowed(a.Uri))a.Cancel=true;};
                core.NewWindowRequested+=(o,a)=>a.Handled=true;
                // Reset the previous release's saved autoplay denial for this origin.
                await core.Profile.SetPermissionStateAsync(CoreWebView2PermissionKind.Autoplay, Program.Root, CoreWebView2PermissionState.Allow);
                core.PermissionRequested+=(o,a)=>{
                    bool voicePermission=a.PermissionKind==CoreWebView2PermissionKind.Microphone ||
                        a.PermissionKind==CoreWebView2PermissionKind.Autoplay;
                    a.State=AllowedOrigin(a.Uri)&&voicePermission?CoreWebView2PermissionState.Allow:CoreWebView2PermissionState.Deny;
                };
                core.WebMessageReceived+=(o,a)=>{if(!Allowed(a.Source))return;switch(a.TryGetWebMessageAsString()){case "ptt-on":ptt=true;break;case "ptt-off":ptt=false;break;case "updates":CheckUpdate(true);break;}};
                core.Navigate(Program.Root+"voice_desktop.php?version="+Program.Version);
                RegisterHotKey(Handle,Hotkey,0x4006,(uint)Keys.M);
                keys.Start();
            } catch(Exception ex) {
                if(MessageBox.Show("Não foi possível iniciar o WebView2. "+ex.Message+"\nAbrir a página de instalação da Microsoft?","MineChat",MessageBoxButtons.YesNo)==DialogResult.Yes)
                    Process.Start("https://developer.microsoft.com/microsoft-edge/webview2/");
            }
        };
    }
    static bool AllowedOrigin(string value) {
        Uri u; return Uri.TryCreate(value,UriKind.Absolute,out u)&&u.Scheme=="https"&&u.Host=="app.jose.casallecchio.nom.br"&&u.IsDefaultPort;
    }
    static bool Allowed(string value) {
        Uri u; return Uri.TryCreate(value,UriKind.Absolute,out u)&&u.Scheme=="https"&&u.Host=="app.jose.casallecchio.nom.br"&&u.IsDefaultPort&&u.AbsolutePath=="/minedev/voice_desktop.php";
    }
    void RestoreWindow(){Show();WindowState=FormWindowState.Normal;Activate();}
    void Send(string value){if(web.CoreWebView2!=null) web.CoreWebView2.PostWebMessageAsString(value);}
    protected override void WndProc(ref Message m){if(m.Msg==0x0312&&m.WParam.ToInt32()==Hotkey)Send("mute");base.WndProc(ref m);}
    sealed class Release {public string version{get;set;} public string sha256{get;set;} public string file{get;set;}}
    async void CheckUpdate(bool manual){
        if(checking)return; checking=true;
        Send("update-status:Verificando atualizações…");
        try {
            using(var client=new WebClient()){
                string root=Program.Root+"minechat-windows/";
                client.CachePolicy=new System.Net.Cache.RequestCachePolicy(System.Net.Cache.RequestCacheLevel.NoCacheNoStore);
                var manifest=new JavaScriptSerializer().Deserialize<Release>(await client.DownloadStringTaskAsync(root+"version.json?t="+DateTimeOffset.UtcNow.ToUnixTimeSeconds()));
                if(new Version(manifest.version)<=new Version(Program.Version)){Send("update-status:MineChat está atualizado.");return;}
                if(manifest.file!="MineChat-"+manifest.version+".exe"||!System.Text.RegularExpressions.Regex.IsMatch(manifest.sha256,"^[a-fA-F0-9]{64}$"))throw new InvalidDataException("Manifesto inválido.");
                if(!manual){Send("update-status:Atualização "+manifest.version+" disponível.");return;}
                Send("update-status:Baixando atualização "+manifest.version+"…");
                string target=Path.Combine(Program.Data,manifest.file);
                string temp=target+".download";
                await client.DownloadFileTaskAsync(root+manifest.file,temp);
                using(var hash=SHA256.Create())using(var file=File.OpenRead(temp)){
                    string actual=BitConverter.ToString(hash.ComputeHash(file)).Replace("-","");
                    if(!actual.Equals(manifest.sha256,StringComparison.OrdinalIgnoreCase))throw new InvalidDataException("Arquivo de atualização inválido.");
                }
                if(File.Exists(target))File.Delete(target);
                File.Move(temp,target);
                using(var reg=Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run",true)){
                    if(reg!=null && reg.GetValue("MineChatDesktop")!=null)reg.SetValue("MineChatDesktop","\""+target+"\"");
                }
                Send("update-status:Atualização verificada. Reiniciando…");
                Process.Start(target,"--wait-for-exit "+Process.GetCurrentProcess().Id);
                exiting=true; Close();
            }
        } catch(Exception e){Send("update-status:Falha na atualização. "+e.Message);}
        finally{checking=false;}
    }
}
