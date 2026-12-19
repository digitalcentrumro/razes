; Răzeș for Windows: installer built with Inno Setup 6 or 7 (https://jrsoftware.org/isinfo.php).
; Do not compile this file by hand: packaging/windows/build.ps1 prepares dist\windows and passes the version.
;
; Installs for the current user only (no administrator rights needed): the program in %LOCALAPPDATA%\Programs\Razes,
; the data in %LOCALAPPDATA%\Razes (kept on uninstall and on update), backups in Documents\Răzeș\Backup.

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#define Dist "..\..\dist\windows"

[Setup]
AppId={{B942F482-EC95-47FE-ADB9-53C53FCAE52F}
AppName=Răzeș
AppVersion={#AppVersion}
AppVerName=Răzeș {#AppVersion}
AppPublisher=DIGITAL CENTRUM SRL
AppPublisherURL=https://digitalcentrum.ro
AppSupportURL=https://github.com/digitalcentrumro/razes/issues
AppUpdatesURL=https://github.com/digitalcentrumro/razes/releases
DefaultDirName={localappdata}\Programs\Razes
DefaultGroupName=Răzeș
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=..\..\dist
OutputBaseFilename=Razes-Setup-{#AppVersion}
SetupIconFile={#Dist}\razes.ico
UninstallDisplayIcon={app}\Razes.exe
LicenseFile=..\..\LICENSE
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=no

[Languages]
; Romanian is not shipped with Inno Setup: the community translation from jrsoftware/issrc (Files/Languages/Unofficial) is kept here.
Name: "ro"; MessagesFile: "Romanian.isl"
Name: "hu"; MessagesFile: "compiler:Languages\Hungarian.isl"

[Messages]
; Romanian.isl is written for Inno Setup 6; these Inno Setup 7 messages are missing from it.
ro.RetryCancelSelectAction=Alegeți ce faceți
ro.RetryCancelRetry=&Încearcă din nou
ro.RetryCancelCancel=Anulează
ro.ErrorExtracting=Eroare la dezarhivare
ro.ExtractingLabel=Se dezarhivează...

[CustomMessages]
ro.Stop=Oprește Răzeș
hu.Stop=A Răzeș leállítása
ro.Network=Permite accesul din rețea
hu.Network=Hozzáférés engedélyezése a hálózatról
ro.LocalOnly=Doar pe acest calculator
hu.LocalOnly=Csak ezen a számítógépen
ro.Backups=Deschide folderul de backup
hu.Backups=A mentések mappájának megnyitása
ro.Autostart=Pornește Răzeș odată cu Windows (se deschide mai repede)
hu.Autostart=A Răzeș indítása a Windows-szal együtt (gyorsabban nyílik meg)
ro.Launch=Deschide Răzeș
hu.Launch=A Răzeș megnyitása

[Tasks]
Name: "autostart"; Description: "{cm:Autostart}"; Flags: unchecked

[Files]
Source: "{#Dist}\Razes.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Dist}\razes.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Dist}\node\*"; DestDir: "{app}\node"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#Dist}\app\*"; DestDir: "{app}\app"; Flags: ignoreversion recursesubdirs createallsubdirs
; An update replaces the program; old app files that are no longer shipped go first.
[InstallDelete]
Type: filesandordirs; Name: "{app}\app"

[Icons]
Name: "{userdesktop}\Răzeș"; Filename: "{app}\Razes.exe"; IconFilename: "{app}\razes.ico"
Name: "{group}\Răzeș"; Filename: "{app}\Razes.exe"; IconFilename: "{app}\razes.ico"
Name: "{group}\{cm:Stop}"; Filename: "{app}\Razes.exe"; Parameters: "--stop"; IconFilename: "{app}\razes.ico"
Name: "{group}\{cm:Network}"; Filename: "{app}\Razes.exe"; Parameters: "--network on"; IconFilename: "{app}\razes.ico"
Name: "{group}\{cm:LocalOnly}"; Filename: "{app}\Razes.exe"; Parameters: "--network off"; IconFilename: "{app}\razes.ico"
Name: "{group}\{cm:Backups}"; Filename: "{app}\Razes.exe"; Parameters: "--backups"; IconFilename: "{app}\razes.ico"
Name: "{userstartup}\Răzeș"; Filename: "{app}\Razes.exe"; Parameters: "--start"; IconFilename: "{app}\razes.ico"; Tasks: autostart

[Run]
Filename: "{app}\Razes.exe"; Description: "{cm:Launch}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{app}\Razes.exe"; Parameters: "--stop"; RunOnceId: "StopRazes"; Flags: runhidden

[Code]
// Before an update, the running server must stop so its files can be replaced.
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Code: Integer;
begin
  if FileExists(ExpandConstant('{app}\Razes.exe')) then
    Exec(ExpandConstant('{app}\Razes.exe'), '--stop', '', SW_HIDE, ewWaitUntilTerminated, Code);
  Result := '';
end;
