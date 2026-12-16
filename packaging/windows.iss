[Setup]
AppId=bganioglu.Orbit
AppName=Orbit
AppVersion={#Version}
AppPublisher=Orbit contributors
AppPublisherURL=https://github.com/bganioglu/Orbit
DefaultDirName={localappdata}\Programs\Orbit Desktop
DisableDirPage=yes
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
SetupIconFile=..\orbit.ico
UninstallDisplayIcon={app}\Orbit.exe
OutputDir=..\release
OutputBaseFilename=Orbit-Windows-x64-Setup
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; Flags: unchecked

[Files]
Source: "..\build\Orbit-win32-x64\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\Orbit"; Filename: "{app}\Orbit.exe"; WorkingDir: "{app}"
Name: "{userdesktop}\Orbit"; Filename: "{app}\Orbit.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\Orbit.exe"; Description: "Launch Orbit"; Flags: nowait postinstall skipifsilent
