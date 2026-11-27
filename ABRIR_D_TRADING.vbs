Option Explicit
' D_Trading: um clique abre ou inicia o diario sem precisar executar Python manualmente.
' Mantem banco e credenciais na pasta data da instalacao existente.
Dim fso, shell, root, bat, req, port, url, found, statusText
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
root = fso.GetParentFolderName(WScript.ScriptFullName)
bat = fso.BuildPath(root, "INICIAR_DIARIO.bat")

If Not fso.FileExists(bat) Then
  MsgBox "Nao encontrei INICIAR_DIARIO.bat nesta pasta. Mantenha o atalho apontando para a instalacao correta.", vbCritical, "D_Trading"
  WScript.Quit 1
End If

' Se o aplicativo ja estiver aberto, reutilize a janela/servidor.
found = False
' Consulta apenas as portas mais comuns. Se nao houver servidor, inicia imediatamente.
For port = 8765 To 8766
  On Error Resume Next
  Err.Clear
  Set req = CreateObject("MSXML2.ServerXMLHTTP.6.0")
  req.setTimeouts 80, 80, 80, 120
  req.open "GET", "http://127.0.0.1:" & port & "/api/state", False
  req.send
  If Err.Number = 0 Then
    If req.Status = 200 Then
      statusText = req.responseText
      If InStr(1, statusText, """trades""", vbTextCompare) > 0 And InStr(1, statusText, """accounts""", vbTextCompare) > 0 Then
        url = "http://127.0.0.1:" & port & "/"
        found = True
      End If
    End If
  End If
  On Error GoTo 0
  If found Then Exit For
Next

If found Then
  shell.Run url, 1, False
Else
  ' Inicia o mesmo .bat existente, minimizado; app.py abre o navegador automaticamente.
  shell.Run Chr(34) & bat & Chr(34), 7, False
End If
