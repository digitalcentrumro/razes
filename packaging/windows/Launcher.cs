// Răzeș for Windows: the program behind the desktop icon. Compiled by build.ps1 with the C# compiler that ships with
// Windows (.NET Framework 4), so it is plain C# 5: no string interpolation, no "?." operator.
//
//   Razes.exe               starts Răzeș in the background (if it is not running) and opens it in its own window
//   Razes.exe --start       only starts the server (no window), e.g. when Windows starts
//   Razes.exe --stop        stops the background server
//   Razes.exe --network on  lets other computers on the local network open Răzeș (restarts the server)
//   Razes.exe --network off only this computer
//   Razes.exe --backups     opens the backup folder
//
// Data:    %LOCALAPPDATA%\Razes\data      (database, key, logs; kept when Răzeș is uninstalled or updated)
// Backups: Documents\Răzeș\Backup
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: System.Reflection.AssemblyTitle("Răzeș")]
[assembly: System.Reflection.AssemblyCompany("DIGITAL CENTRUM SRL")]
[assembly: System.Reflection.AssemblyProduct("Răzeș")]

static class Launcher
{
    const int DefaultPort = 4600;
    static readonly string InstallDir = AppDomain.CurrentDomain.BaseDirectory;
    // RAZES_HOME / RAZES_BACKUP_DIR override the folders (tests, portable use).
    static readonly string Home = Environment.GetEnvironmentVariable("RAZES_HOME") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Razes");
    static readonly string DataDir = Path.Combine(Home, "data");
    static readonly string ConfigFile = Path.Combine(Home, "config.txt");
    static readonly string PidFile = Path.Combine(Home, "server.pid");
    static readonly string BackupDir = Environment.GetEnvironmentVariable("RAZES_BACKUP_DIR") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Răzeș", "Backup");

    [STAThread]
    static int Main(string[] args)
    {
        Directory.CreateDirectory(DataDir);
        string cmd = args.Length > 0 ? args[0].ToLowerInvariant() : "";
        try
        {
            if (cmd == "--stop") { Stop(); return 0; }
            if (cmd == "--start") return Healthy(Port()) || Start() ? 0 : 1;
            if (cmd == "--backups") { Directory.CreateDirectory(BackupDir); Process.Start("explorer.exe", "\"" + BackupDir + "\""); return 0; }
            if (cmd == "--network")
            {
                bool on = args.Length > 1 && args[1].ToLowerInvariant() == "on";
                WriteConfig(Port(), on);
                Stop();
                if (!Start()) return 1;
                if (on)
                    MessageBox.Show("Colegii din aceeași rețea deschid Răzeș în browser la adresa:\n\n" + LanAddresses(Port()) +
                        "\n\nDacă Windows întreabă, permiteți accesul pentru „Node.js” în rețelele private.", "Răzeș", MessageBoxButtons.OK, MessageBoxIcon.Information);
                else
                    MessageBox.Show("Răzeș se deschide acum doar pe acest calculator.", "Răzeș", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return 0;
            }
            if (!Healthy(Port()) && !Start()) return 1;
            OpenWindow("http://localhost:" + Port() + "/app");
            return 0;
        }
        catch (Exception e)
        {
            MessageBox.Show("Răzeș nu a putut porni:\n\n" + e.Message + "\n\nDetalii în " + Path.Combine(DataDir, "razes.log"), "Răzeș", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    // config.txt: "port=4600" and "network=on|off", one per line.
    static int Port()
    {
        int port = DefaultPort;
        foreach (string line in ReadConfig()) if (line.StartsWith("port=")) int.TryParse(line.Substring(5), out port);
        return port;
    }
    static bool Network()
    {
        foreach (string line in ReadConfig()) if (line == "network=on") return true;
        return false;
    }
    static string[] ReadConfig() { return File.Exists(ConfigFile) ? File.ReadAllLines(ConfigFile) : new string[0]; }
    static void WriteConfig(int port, bool network) { File.WriteAllText(ConfigFile, "port=" + port + "\r\nnetwork=" + (network ? "on" : "off") + "\r\n"); }

    static bool Healthy(int port)
    {
        try
        {
            var req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/api/health");
            req.Timeout = 1500;
            using (var res = (HttpWebResponse)req.GetResponse()) return res.StatusCode == HttpStatusCode.OK;
        }
        catch { return false; }
    }

    static string NodeExe()
    {
        string bundled = Path.Combine(InstallDir, "node", "node.exe");
        return File.Exists(bundled) ? bundled : "node.exe"; // running from a development folder: Node from PATH
    }

    // Starts the server hidden and waits (with a small window) until it answers.
    static bool Start()
    {
        int port = Port();
        var psi = new ProcessStartInfo(NodeExe(), "server.js");
        psi.WorkingDirectory = Path.Combine(InstallDir, "app");
        psi.UseShellExecute = false;
        psi.CreateNoWindow = true;
        psi.RedirectStandardOutput = true;
        psi.RedirectStandardError = true;
        psi.StandardOutputEncoding = Encoding.UTF8;
        psi.StandardErrorEncoding = Encoding.UTF8;
        psi.EnvironmentVariables["NODE_ENV"] = "production";
        psi.EnvironmentVariables["PORT"] = port.ToString();
        psi.EnvironmentVariables["HOSTNAME"] = Network() ? "0.0.0.0" : "127.0.0.1";
        psi.EnvironmentVariables["RAZES_DATA_DIR"] = DataDir;
        psi.EnvironmentVariables["RAZES_BACKUP_DIR"] = BackupDir;
        psi.EnvironmentVariables["RAZES_INSTALLER"] = "windows";
        psi.EnvironmentVariables["NEXT_TELEMETRY_DISABLED"] = "1";
        var log = new StreamWriter(Path.Combine(DataDir, "razes.log"), true, new UTF8Encoding(false));
        log.AutoFlush = true;
        log.WriteLine("---- " + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " start, port " + port);
        var p = new Process();
        p.StartInfo = psi;
        p.OutputDataReceived += (s, e) => { if (e.Data != null) lock (log) log.WriteLine(e.Data); };
        p.ErrorDataReceived += (s, e) => { if (e.Data != null) lock (log) log.WriteLine(e.Data); };
        p.Start();
        p.BeginOutputReadLine();
        p.BeginErrorReadLine();
        File.WriteAllText(PidFile, p.Id.ToString());

        bool ok = false;
        using (var splash = Splash())
        {
            splash.Show();
            for (int i = 0; i < 120 && !ok; i++)
            {
                Application.DoEvents();
                if (p.HasExited) break;
                ok = Healthy(port);
                if (!ok) Thread.Sleep(500);
            }
        }
        if (!ok)
            MessageBox.Show("Răzeș nu a pornit. Dacă un alt program folosește portul " + port + ", schimbați-l în " + ConfigFile +
                ".\n\nDetalii în " + Path.Combine(DataDir, "razes.log"), "Răzeș", MessageBoxButtons.OK, MessageBoxIcon.Error);
        return ok;
    }

    static Form Splash()
    {
        var f = new Form();
        f.Text = "Răzeș";
        f.FormBorderStyle = FormBorderStyle.FixedDialog;
        f.ControlBox = false;
        f.StartPosition = FormStartPosition.CenterScreen;
        f.ClientSize = new Size(340, 90);
        f.ShowInTaskbar = true;
        try { f.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
        var label = new Label();
        label.Text = "Se pornește Răzeș…";
        label.Font = new Font("Segoe UI", 12);
        label.Dock = DockStyle.Fill;
        label.TextAlign = ContentAlignment.MiddleCenter;
        f.Controls.Add(label);
        return f;
    }

    static void Stop()
    {
        if (!File.Exists(PidFile)) return;
        int pid;
        if (int.TryParse(File.ReadAllText(PidFile).Trim(), out pid))
        {
            try
            {
                var p = Process.GetProcessById(pid);
                if (p.ProcessName.ToLowerInvariant().Contains("node")) { p.Kill(); p.WaitForExit(10000); }
            }
            catch { }
        }
        File.Delete(PidFile);
    }

    // Its own window, without the browser's address bar: Edge (on every Windows 10/11) in app mode, else the default browser.
    static void OpenWindow(string url)
    {
        string[] candidates = {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft", "Edge", "Application", "msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Microsoft", "Edge", "Application", "msedge.exe"),
        };
        foreach (string edge in candidates)
        {
            if (!File.Exists(edge)) continue;
            Process.Start(edge, "--app=" + url + " --window-size=1400,900");
            return;
        }
        Process.Start(url);
    }

    static string LanAddresses(int port)
    {
        var sb = new StringBuilder();
        foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
        {
            if (ni.OperationalStatus != OperationalStatus.Up || ni.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
            foreach (var a in ni.GetIPProperties().UnicastAddresses)
                if (a.Address.AddressFamily == AddressFamily.InterNetwork) sb.Append("http://" + a.Address + ":" + port + "\n");
        }
        return sb.Length > 0 ? sb.ToString().TrimEnd() : "(nu am găsit o rețea activă)";
    }
}
