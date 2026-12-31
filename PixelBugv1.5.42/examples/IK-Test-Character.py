import base64
import json
import math
import bpy
from mathutils import Matrix, Vector

PAYLOAD = (
    "eyJmb3JtYXQiOiJwaXhlbGJ1Zy1ibGVuZGVyLXNjZW5lIiwidmVyc2lvbiI6MSwic291cmNlSWQiOiJwaXhlbGJ1Zy1pay10ZXN0LWNoYXJhY3RlciIsIm5h"
    "bWUiOiJJSyBUZXN0IENoYXJhY3RlciIsImRpbWVuc2lvbnMiOlsxNiwyNCw4XSwiZ2VvbWV0cnkiOiJzdXJmYWNlIiwiZGVmb3JtYXRpb24iOiJzbW9vdGgi"
    "LCJtYXRlcmlhbHMiOltbIm1hdHRlLWYwYzc4YyIsIiNmMGM3OGMiLCJtYXR0ZSJdLFsibWF0dGUtNjU5YjljIiwiIzY1OWI5YyIsIm1hdHRlIl0sWyJtYXR0"
    "ZS01NzVmNzkiLCIjNTc1Zjc5IiwibWF0dGUiXSxbIm1hdHRlLTc3OTRjOCIsIiM3Nzk0YzgiLCJtYXR0ZSJdLFsibWF0dGUtYzU4YzY4IiwiI2M1OGM2OCIs"
    "Im1hdHRlIl0sWyJtYXR0ZS0zOTNiNGEiLCIjMzkzYjRhIiwibWF0dGUiXV0sImJvbmVzIjpbeyJpZCI6ImJvbmUtcm9vdCIsIm5hbWUiOiJSb290Iiwic291"
    "cmNlTmFtZSI6IlJvb3QiLCJwYXJ0SWQiOiJyb290IiwicGFyZW50Qm9uZUlkIjoiIiwiaGVhZEpvaW50SWQiOiJqb2ludC1yb290LWhlYWQiLCJ0YWlsSm9p"
    "bnRJZCI6ImpvaW50LXJvb3QiLCJoZWFkIjpbOCw2LDRdLCJ0YWlsIjpbOCwxMiw0XSwiaGVhZEdsdGYiOls4LDE4LDRdLCJ0YWlsR2x0ZiI6WzgsMTIsNF0s"
    "ImhlYWRCbGVuZGVyIjpbOCwtNCwxOF0sInRhaWxCbGVuZGVyIjpbOCwtNCwxMl0sInJvbGxEZWdyZWVzIjowLCJkZWZvcm0iOnRydWUsImNvbm5lY3RlZCI6"
    "ZmFsc2UsImJpbmRSYWRpdXMiOjEuNSwiYm91bmRWb3hlbENvdW50IjoyMTZ9LHsiaWQiOiJib25lLWhpcC1sIiwibmFtZSI6IkhpcC5MIiwic291cmNlTmFt"
    "ZSI6IkhpcC5MIiwicGFydElkIjoiaGlwLWwiLCJwYXJlbnRCb25lSWQiOiJib25lLXJvb3QiLCJoZWFkSm9pbnRJZCI6ImpvaW50LXJvb3QiLCJ0YWlsSm9p"
    "bnRJZCI6ImpvaW50LWhpcC1sIiwiaGVhZCI6WzgsMTIsNF0sInRhaWwiOls1LDEyLDRdLCJoZWFkR2x0ZiI6WzgsMTIsNF0sInRhaWxHbHRmIjpbNSwxMiw0"
    "XSwiaGVhZEJsZW5kZXIiOls4LC00LDEyXSwidGFpbEJsZW5kZXIiOls1LC00LDEyXSwicm9sbERlZ3JlZXMiOjAsImRlZm9ybSI6dHJ1ZSwiY29ubmVjdGVk"
    "Ijp0cnVlLCJiaW5kUmFkaXVzIjoxLjUsImJvdW5kVm94ZWxDb3VudCI6MH0seyJpZCI6ImJvbmUtdGhpZ2gtbCIsIm5hbWUiOiJUaGlnaC5MIiwic291cmNl"
    "TmFtZSI6IlRoaWdoLkwiLCJwYXJ0SWQiOiJ0aGlnaC1sIiwicGFyZW50Qm9uZUlkIjoiYm9uZS1oaXAtbCIsImhlYWRKb2ludElkIjoiam9pbnQtaGlwLWwi"
    "LCJ0YWlsSm9pbnRJZCI6ImpvaW50LXRoaWdoLWwiLCJoZWFkIjpbNSwxMiw0XSwidGFpbCI6WzUsMTcsNV0sImhlYWRHbHRmIjpbNSwxMiw0XSwidGFpbEds"
    "dGYiOls1LDcsNV0sImhlYWRCbGVuZGVyIjpbNSwtNCwxMl0sInRhaWxCbGVuZGVyIjpbNSwtNSw3XSwicm9sbERlZ3JlZXMiOjAsImRlZm9ybSI6dHJ1ZSwi"
    "Y29ubmVjdGVkIjp0cnVlLCJiaW5kUmFkaXVzIjoxLjUsImJvdW5kVm94ZWxDb3VudCI6MTZ9LHsiaWQiOiJib25lLXNoaW4tbCIsIm5hbWUiOiJTaGluLkwi"
    "LCJzb3VyY2VOYW1lIjoiU2hpbi5MIiwicGFydElkIjoic2hpbi1sIiwicGFyZW50Qm9uZUlkIjoiYm9uZS10aGlnaC1sIiwiaGVhZEpvaW50SWQiOiJqb2lu"
    "dC10aGlnaC1sIiwidGFpbEpvaW50SWQiOiJqb2ludC1zaGluLWwiLCJoZWFkIjpbNSwxNyw1XSwidGFpbCI6WzUsMjMsNF0sImhlYWRHbHRmIjpbNSw3LDVd"
    "LCJ0YWlsR2x0ZiI6WzUsMSw0XSwiaGVhZEJsZW5kZXIiOls1LC01LDddLCJ0YWlsQmxlbmRlciI6WzUsLTQsMV0sInJvbGxEZWdyZWVzIjowLCJkZWZvcm0i"
    "OnRydWUsImNvbm5lY3RlZCI6dHJ1ZSwiYmluZFJhZGl1cyI6MS41LCJib3VuZFZveGVsQ291bnQiOjI0fSx7ImlkIjoiYm9uZS1mb290LWwiLCJuYW1lIjoi"
    "Rm9vdC5MIiwic291cmNlTmFtZSI6IkZvb3QuTCIsInBhcnRJZCI6ImZvb3QtbCIsInBhcmVudEJvbmVJZCI6ImJvbmUtc2hpbi1sIiwiaGVhZEpvaW50SWQi"
    "OiJqb2ludC1zaGluLWwiLCJ0YWlsSm9pbnRJZCI6ImpvaW50LWZvb3QtbCIsImhlYWQiOls1LDIzLDRdLCJ0YWlsIjpbNSwyMyw3XSwiaGVhZEdsdGYiOls1"
    "LDEsNF0sInRhaWxHbHRmIjpbNSwxLDddLCJoZWFkQmxlbmRlciI6WzUsLTQsMV0sInRhaWxCbGVuZGVyIjpbNSwtNywxXSwicm9sbERlZ3JlZXMiOjAsImRl"
    "Zm9ybSI6dHJ1ZSwiY29ubmVjdGVkIjp0cnVlLCJiaW5kUmFkaXVzIjoxLjUsImJvdW5kVm94ZWxDb3VudCI6OH0seyJpZCI6ImJvbmUtaGlwLXIiLCJuYW1l"
    "IjoiSGlwLlIiLCJzb3VyY2VOYW1lIjoiSGlwLlIiLCJwYXJ0SWQiOiJoaXAtciIsInBhcmVudEJvbmVJZCI6ImJvbmUtcm9vdCIsImhlYWRKb2ludElkIjoi"
    "am9pbnQtcm9vdCIsInRhaWxKb2ludElkIjoiam9pbnQtaGlwLXIiLCJoZWFkIjpbOCwxMiw0XSwidGFpbCI6WzExLDEyLDRdLCJoZWFkR2x0ZiI6WzgsMTIs"
    "NF0sInRhaWxHbHRmIjpbMTEsMTIsNF0sImhlYWRCbGVuZGVyIjpbOCwtNCwxMl0sInRhaWxCbGVuZGVyIjpbMTEsLTQsMTJdLCJyb2xsRGVncmVlcyI6MCwi"
    "ZGVmb3JtIjp0cnVlLCJjb25uZWN0ZWQiOnRydWUsImJpbmRSYWRpdXMiOjEuNSwiYm91bmRWb3hlbENvdW50IjowfSx7ImlkIjoiYm9uZS10aGlnaC1yIiwi"
    "bmFtZSI6IlRoaWdoLlIiLCJzb3VyY2VOYW1lIjoiVGhpZ2guUiIsInBhcnRJZCI6InRoaWdoLXIiLCJwYXJlbnRCb25lSWQiOiJib25lLWhpcC1yIiwiaGVh"
    "ZEpvaW50SWQiOiJqb2ludC1oaXAtciIsInRhaWxKb2ludElkIjoiam9pbnQtdGhpZ2gtciIsImhlYWQiOlsxMSwxMiw0XSwidGFpbCI6WzExLDE3LDVdLCJo"
    "ZWFkR2x0ZiI6WzExLDEyLDRdLCJ0YWlsR2x0ZiI6WzExLDcsNV0sImhlYWRCbGVuZGVyIjpbMTEsLTQsMTJdLCJ0YWlsQmxlbmRlciI6WzExLC01LDddLCJy"
    "b2xsRGVncmVlcyI6MCwiZGVmb3JtIjp0cnVlLCJjb25uZWN0ZWQiOnRydWUsImJpbmRSYWRpdXMiOjEuNSwiYm91bmRWb3hlbENvdW50IjoxNn0seyJpZCI6"
    "ImJvbmUtc2hpbi1yIiwibmFtZSI6IlNoaW4uUiIsInNvdXJjZU5hbWUiOiJTaGluLlIiLCJwYXJ0SWQiOiJzaGluLXIiLCJwYXJlbnRCb25lSWQiOiJib25l"
    "LXRoaWdoLXIiLCJoZWFkSm9pbnRJZCI6ImpvaW50LXRoaWdoLXIiLCJ0YWlsSm9pbnRJZCI6ImpvaW50LXNoaW4tciIsImhlYWQiOlsxMSwxNyw1XSwidGFp"
    "bCI6WzExLDIzLDRdLCJoZWFkR2x0ZiI6WzExLDcsNV0sInRhaWxHbHRmIjpbMTEsMSw0XSwiaGVhZEJsZW5kZXIiOlsxMSwtNSw3XSwidGFpbEJsZW5kZXIi"
    "OlsxMSwtNCwxXSwicm9sbERlZ3JlZXMiOjAsImRlZm9ybSI6dHJ1ZSwiY29ubmVjdGVkIjp0cnVlLCJiaW5kUmFkaXVzIjoxLjUsImJvdW5kVm94ZWxDb3Vu"
    "dCI6MjR9LHsiaWQiOiJib25lLWZvb3QtciIsIm5hbWUiOiJGb290LlIiLCJzb3VyY2VOYW1lIjoiRm9vdC5SIiwicGFydElkIjoiZm9vdC1yIiwicGFyZW50"
    "Qm9uZUlkIjoiYm9uZS1zaGluLXIiLCJoZWFkSm9pbnRJZCI6ImpvaW50LXNoaW4tciIsInRhaWxKb2ludElkIjoiam9pbnQtZm9vdC1yIiwiaGVhZCI6WzEx"
    "LDIzLDRdLCJ0YWlsIjpbMTEsMjMsN10sImhlYWRHbHRmIjpbMTEsMSw0XSwidGFpbEdsdGYiOlsxMSwxLDddLCJoZWFkQmxlbmRlciI6WzExLC00LDFdLCJ0"
    "YWlsQmxlbmRlciI6WzExLC03LDFdLCJyb2xsRGVncmVlcyI6MCwiZGVmb3JtIjp0cnVlLCJjb25uZWN0ZWQiOnRydWUsImJpbmRSYWRpdXMiOjEuNSwiYm91"
    "bmRWb3hlbENvdW50Ijo4fV0sImlrQ2hhaW5zIjpbeyJ1cHBlckJvbmVJZCI6ImJvbmUtdGhpZ2gtbCIsImVuZEJvbmVJZCI6ImJvbmUtc2hpbi1sIiwiZm9v"
    "dEJvbmVJZCI6ImJvbmUtZm9vdC1sIiwidGFyZ2V0IjpbNSwtNCwxXSwicG9sZSI6WzUsLTEyLDddfSx7InVwcGVyQm9uZUlkIjoiYm9uZS10aGlnaC1yIiwi"
    "ZW5kQm9uZUlkIjoiYm9uZS1zaGluLXIiLCJmb290Qm9uZUlkIjoiYm9uZS1mb290LXIiLCJ0YXJnZXQiOlsxMSwtNCwxXSwicG9sZSI6WzExLC0xMiw3XX1d"
    "LCJwb3NlU2tpbiI6W3siaWQiOiJib25lLXJvb3QiLCJtYXRyaXgiOlsxLDAsMCwwLDAsMSwwLDAsMCwwLDEsMCwwLDAsMCwxXX0seyJpZCI6ImJvbmUtaGlw"
    "LWwiLCJtYXRyaXgiOlsxLDAsMCwwLDAsMSwwLDAsMCwwLDEsMCwwLDAsMCwxXX0seyJpZCI6ImJvbmUtdGhpZ2gtbCIsIm1hdHJpeCI6WzEsMCwwLDAsMCwx"
    "LC0yLjc3NTU1NzU2MTU2Mjg5MTRlLTE3LDAsMCwwLDEsMCwwLC0xLjc3NjM1NjgzOTQwMDI1MDVlLTE1LC04Ljg4MTc4NDE5NzAwMTI1MmUtMTYsMV19LHsi"
    "aWQiOiJib25lLXNoaW4tbCIsIm1hdHJpeCI6WzEsMCwwLDAsMCwxLC0yLjc3NTU1NzU2MTU2Mjg5MTRlLTE3LDAsMCw4LjMyNjY3MjY4NDY4ODY3NGUtMTcs"
    "MSwwLDguODgxNzg0MTk3MDAxMjUyZS0xNiwtMy41NTI3MTM2Nzg4MDA1MDFlLTE1LC04Ljg4MTc4NDE5NzAwMTI1MmUtMTYsMV19LHsiaWQiOiJib25lLWZv"
    "b3QtbCIsIm1hdHJpeCI6WzEsMCwwLDAsMCwxLC0yLjc3NTU1NzU2MTU2Mjg5MTRlLTE3LDAsMCw4LjMyNjY3MjY4NDY4ODY3NGUtMTcsMSwwLDguODgxNzg0"
    "MTk3MDAxMjUyZS0xNiwwLC00LjQ0MDg5MjA5ODUwMDYyNmUtMTYsMV19LHsiaWQiOiJib25lLWhpcC1yIiwibWF0cml4IjpbMSwwLDAsMCwwLDEsMCwwLDAs"
    "MCwxLDAsMCwwLDAsMV19LHsiaWQiOiJib25lLXRoaWdoLXIiLCJtYXRyaXgiOlsxLDAsMCwwLDAsMSwtMi43NzU1NTc1NjE1NjI4OTE0ZS0xNywwLDAsMCwx"
    "LDAsMCwtMS43NzYzNTY4Mzk0MDAyNTA1ZS0xNSwtOC44ODE3ODQxOTcwMDEyNTJlLTE2LDFdfSx7ImlkIjoiYm9uZS1zaGluLXIiLCJtYXRyaXgiOlsxLDAs"
    "MCwwLDAsMSwtMi43NzU1NTc1NjE1NjI4OTE0ZS0xNywwLDAsOC4zMjY2NzI2ODQ2ODg2NzRlLTE3LDEsMCwtMS43NzYzNTY4Mzk0MDAyNTA1ZS0xNSwtMy41"
    "NTI3MTM2Nzg4MDA1MDFlLTE1LC04Ljg4MTc4NDE5NzAwMTI1MmUtMTYsMV19LHsiaWQiOiJib25lLWZvb3QtciIsIm1hdHJpeCI6WzEsMCwwLDAsMCwxLC0y"
    "Ljc3NTU1NzU2MTU2Mjg5MTRlLTE3LDAsMCw4LjMyNjY3MjY4NDY4ODY3NGUtMTcsMSwwLC0xLjc3NjM1NjgzOTQwMDI1MDVlLTE1LDAsLTQuNDQwODkyMDk4"
    "NTAwNjI2ZS0xNiwxXX1dLCJjdWJlcyI6W1s2LDEsMiwwLDAsW1swLDFdXV0sWzcsMSwyLDAsMCxbWzAsMV1dXSxbOCwxLDIsMCwwLFtbMCwxXV1dLFs5LDEs"
    "MiwwLDAsW1swLDFdXV0sWzYsMiwyLDAsMCxbWzAsMV1dXSxbNywyLDIsMCwwLFtbMCwxXV1dLFs4LDIsMiwwLDAsW1swLDFdXV0sWzksMiwyLDAsMCxbWzAs"
    "MV1dXSxbNiwzLDIsMCwwLFtbMCwxXV1dLFs3LDMsMiwwLDAsW1swLDFdXV0sWzgsMywyLDAsMCxbWzAsMV1dXSxbOSwzLDIsMCwwLFtbMCwxXV1dLFs2LDQs"
    "MiwwLDAsW1swLDFdXV0sWzcsNCwyLDAsMCxbWzAsMV1dXSxbOCw0LDIsMCwwLFtbMCwxXV1dLFs5LDQsMiwwLDAsW1swLDFdXV0sWzYsNSwyLDEsMCxbWzAs"
    "MV1dXSxbNyw1LDIsMSwwLFtbMCwxXV1dLFs4LDUsMiwxLDAsW1swLDFdXV0sWzksNSwyLDEsMCxbWzAsMV1dXSxbNiw2LDIsMSwwLFtbMCwxXV1dLFs3LDYs"
    "MiwxLDAsW1swLDFdXV0sWzgsNiwyLDEsMCxbWzAsMV1dXSxbOSw2LDIsMSwwLFtbMCwxXV1dLFs2LDcsMiwxLDAsW1swLDFdXV0sWzcsNywyLDEsMCxbWzAs"
    "MV1dXSxbOCw3LDIsMSwwLFtbMCwxXV1dLFs5LDcsMiwxLDAsW1swLDFdXV0sWzYsOCwyLDEsMCxbWzAsMV1dXSxbNyw4LDIsMSwwLFtbMCwxXV1dLFs4LDgs"
    "MiwxLDAsW1swLDFdXV0sWzksOCwyLDEsMCxbWzAsMV1dXSxbNiw5LDIsMSwwLFtbMCwxXV1dLFs3LDksMiwxLDAsW1swLDFdXV0sWzgsOSwyLDEsMCxbWzAs"
    "MV1dXSxbOSw5LDIsMSwwLFtbMCwxXV1dLFs2LDEwLDIsMSwwLFtbMCwxXV1dLFs3LDEwLDIsMSwwLFtbMCwxXV1dLFs4LDEwLDIsMSwwLFtbMCwxXV1dLFs5"
    "LDEwLDIsMSwwLFtbMCwxXV1dLFs2LDEsMywwLDAsW1swLDFdXV0sWzcsMSwzLDAsMCxbWzAsMV1dXSxbOCwxLDMsMCwwLFtbMCwxXV1dLFs5LDEsMywwLDAs"
    "W1swLDFdXV0sWzYsMiwzLDAsMCxbWzAsMV1dXSxbNywyLDMsMCwwLFtbMCwxXV1dLFs4LDIsMywwLDAsW1swLDFdXV0sWzksMiwzLDAsMCxbWzAsMV1dXSxb"
    "NiwzLDMsMCwwLFtbMCwxXV1dLFs3LDMsMywwLDAsW1swLDFdXV0sWzgsMywzLDAsMCxbWzAsMV1dXSxbOSwzLDMsMCwwLFtbMCwxXV1dLFs2LDQsMywwLDAs"
    "W1swLDFdXV0sWzcsNCwzLDAsMCxbWzAsMV1dXSxbOCw0LDMsMCwwLFtbMCwxXV1dLFs5LDQsMywwLDAsW1swLDFdXV0sWzYsNSwzLDEsMCxbWzAsMV1dXSxb"
    "Nyw1LDMsMSwwLFtbMCwxXV1dLFs4LDUsMywxLDAsW1swLDFdXV0sWzksNSwzLDEsMCxbWzAsMV1dXSxbNCw2LDMsMSwwLFtbMCwxXV1dLFs1LDYsMywxLDAs"
    "W1swLDFdXV0sWzYsNiwzLDEsMCxbWzAsMV1dXSxbNyw2LDMsMSwwLFtbMCwxXV1dLFs4LDYsMywxLDAsW1swLDFdXV0sWzksNiwzLDEsMCxbWzAsMV1dXSxb"
    "MTAsNiwzLDEsMCxbWzAsMV1dXSxbMTEsNiwzLDEsMCxbWzAsMV1dXSxbNCw3LDMsMSwwLFtbMCwxXV1dLFs1LDcsMywxLDAsW1swLDFdXV0sWzYsNywzLDEs"
    "MCxbWzAsMV1dXSxbNyw3LDMsMSwwLFtbMCwxXV1dLFs4LDcsMywxLDAsW1swLDFdXV0sWzksNywzLDEsMCxbWzAsMV1dXSxbMTAsNywzLDEsMCxbWzAsMV1d"
    "XSxbMTEsNywzLDEsMCxbWzAsMV1dXSxbNCw4LDMsMSwwLFtbMCwxXV1dLFs1LDgsMywxLDAsW1swLDFdXV0sWzYsOCwzLDEsMCxbWzAsMV1dXSxbNyw4LDMs"
    "MSwwLFtbMCwxXV1dLFs4LDgsMywxLDAsW1swLDFdXV0sWzksOCwzLDEsMCxbWzAsMV1dXSxbMTAsOCwzLDEsMCxbWzAsMV1dXSxbMTEsOCwzLDEsMCxbWzAs"
    "MV1dXSxbNCw5LDMsMSwwLFtbMCwxXV1dLFs1LDksMywxLDAsW1swLDFdXV0sWzYsOSwzLDEsMCxbWzAsMV1dXSxbNyw5LDMsMSwwLFtbMCwxXV1dLFs4LDks"
    "MywxLDAsW1swLDFdXV0sWzksOSwzLDEsMCxbWzAsMV1dXSxbMTAsOSwzLDEsMCxbWzAsMV1dXSxbMTEsOSwzLDEsMCxbWzAsMV1dXSxbNiwxMCwzLDEsMCxb"
    "WzAsMV1dXSxbNywxMCwzLDEsMCxbWzAsMV1dXSxbOCwxMCwzLDEsMCxbWzAsMV1dXSxbOSwxMCwzLDEsMCxbWzAsMV1dXSxbNSwxMSwzLDIsMCxbWzAsMV1d"
    "XSxbNiwxMSwzLDIsMCxbWzAsMV1dXSxbNywxMSwzLDIsMCxbWzAsMV1dXSxbOCwxMSwzLDIsMCxbWzAsMV1dXSxbOSwxMSwzLDIsMCxbWzAsMV1dXSxbMTAs"
    "MTEsMywyLDAsW1swLDFdXV0sWzUsMTIsMywyLDAsW1swLDFdXV0sWzYsMTIsMywyLDAsW1swLDFdXV0sWzcsMTIsMywyLDAsW1swLDFdXV0sWzgsMTIsMywy"
    "LDAsW1swLDFdXV0sWzksMTIsMywyLDAsW1swLDFdXV0sWzEwLDEyLDMsMiwwLFtbMCwxXV1dLFs0LDEzLDMsMywyLFtbMiwxXV1dLFs1LDEzLDMsMywyLFtb"
    "MiwxXV1dLFsxMCwxMywzLDQsNixbWzYsMV1dXSxbMTEsMTMsMyw0LDYsW1s2LDFdXV0sWzQsMTQsMywzLDIsW1syLDFdXV0sWzUsMTQsMywzLDIsW1syLDFd"
    "XV0sWzEwLDE0LDMsNCw2LFtbNiwxXV1dLFsxMSwxNCwzLDQsNixbWzYsMV1dXSxbNCwxNSwzLDMsMixbWzIsMV1dXSxbNSwxNSwzLDMsMixbWzIsMV1dXSxb"
    "MTAsMTUsMyw0LDYsW1s2LDFdXV0sWzExLDE1LDMsNCw2LFtbNiwxXV1dLFs0LDE2LDMsMywyLFtbMiwxXV1dLFs1LDE2LDMsMywyLFtbMiwxXV1dLFsxMCwx"
    "NiwzLDQsNixbWzYsMV1dXSxbMTEsMTYsMyw0LDYsW1s2LDFdXV0sWzQsMTcsMywzLDMsW1szLDFdXV0sWzUsMTcsMywzLDMsW1szLDFdXV0sWzEwLDE3LDMs"
    "NCw3LFtbNywxXV1dLFsxMSwxNywzLDQsNyxbWzcsMV1dXSxbNCwxOCwzLDMsMyxbWzMsMV1dXSxbNSwxOCwzLDMsMyxbWzMsMV1dXSxbMTAsMTgsMyw0LDcs"
    "W1s3LDFdXV0sWzExLDE4LDMsNCw3LFtbNywxXV1dLFs0LDE5LDMsMywzLFtbMywxXV1dLFs1LDE5LDMsMywzLFtbMywxXV1dLFsxMCwxOSwzLDQsNyxbWzcs"
    "MV1dXSxbMTEsMTksMyw0LDcsW1s3LDFdXV0sWzQsMjAsMywzLDMsW1szLDFdXV0sWzUsMjAsMywzLDMsW1szLDFdXV0sWzEwLDIwLDMsNCw3LFtbNywxXV1d"
    "LFsxMSwyMCwzLDQsNyxbWzcsMV1dXSxbNCwyMSwzLDMsMyxbWzMsMV1dXSxbNSwyMSwzLDMsMyxbWzMsMV1dXSxbMTAsMjEsMyw0LDcsW1s3LDFdXV0sWzEx"
    "LDIxLDMsNCw3LFtbNywxXV1dLFs0LDIyLDMsMywzLFtbMywxXV1dLFs1LDIyLDMsMywzLFtbMywxXV1dLFsxMCwyMiwzLDQsNyxbWzcsMV1dXSxbMTEsMjIs"
    "Myw0LDcsW1s3LDFdXV0sWzQsMjMsMyw1LDQsW1s0LDFdXV0sWzUsMjMsMyw1LDQsW1s0LDFdXV0sWzEwLDIzLDMsNSw4LFtbOCwxXV1dLFsxMSwyMywzLDUs"
    "OCxbWzgsMV1dXSxbNiwxLDQsMCwwLFtbMCwxXV1dLFs3LDEsNCwwLDAsW1swLDFdXV0sWzgsMSw0LDAsMCxbWzAsMV1dXSxbOSwxLDQsMCwwLFtbMCwxXV1d"
    "LFs2LDIsNCwwLDAsW1swLDFdXV0sWzcsMiw0LDAsMCxbWzAsMV1dXSxbOCwyLDQsMCwwLFtbMCwxXV1dLFs5LDIsNCwwLDAsW1swLDFdXV0sWzYsMyw0LDAs"
    "MCxbWzAsMV1dXSxbNywzLDQsMCwwLFtbMCwxXV1dLFs4LDMsNCwwLDAsW1swLDFdXV0sWzksMyw0LDAsMCxbWzAsMV1dXSxbNiw0LDQsMCwwLFtbMCwxXV1d"
    "LFs3LDQsNCwwLDAsW1swLDFdXV0sWzgsNCw0LDAsMCxbWzAsMV1dXSxbOSw0LDQsMCwwLFtbMCwxXV1dLFs2LDUsNCwxLDAsW1swLDFdXV0sWzcsNSw0LDEs"
    "MCxbWzAsMV1dXSxbOCw1LDQsMSwwLFtbMCwxXV1dLFs5LDUsNCwxLDAsW1swLDFdXV0sWzQsNiw0LDEsMCxbWzAsMV1dXSxbNSw2LDQsMSwwLFtbMCwxXV1d"
    "LFs2LDYsNCwxLDAsW1swLDFdXV0sWzcsNiw0LDEsMCxbWzAsMV1dXSxbOCw2LDQsMSwwLFtbMCwxXV1dLFs5LDYsNCwxLDAsW1swLDFdXV0sWzEwLDYsNCwx"
    "LDAsW1swLDFdXV0sWzExLDYsNCwxLDAsW1swLDFdXV0sWzQsNyw0LDEsMCxbWzAsMV1dXSxbNSw3LDQsMSwwLFtbMCwxXV1dLFs2LDcsNCwxLDAsW1swLDFd"
    "XV0sWzcsNyw0LDEsMCxbWzAsMV1dXSxbOCw3LDQsMSwwLFtbMCwxXV1dLFs5LDcsNCwxLDAsW1swLDFdXV0sWzEwLDcsNCwxLDAsW1swLDFdXV0sWzExLDcs"
    "NCwxLDAsW1swLDFdXV0sWzQsOCw0LDEsMCxbWzAsMV1dXSxbNSw4LDQsMSwwLFtbMCwxXV1dLFs2LDgsNCwxLDAsW1swLDFdXV0sWzcsOCw0LDEsMCxbWzAs"
    "MV1dXSxbOCw4LDQsMSwwLFtbMCwxXV1dLFs5LDgsNCwxLDAsW1swLDFdXV0sWzEwLDgsNCwxLDAsW1swLDFdXV0sWzExLDgsNCwxLDAsW1swLDFdXV0sWzQs"
    "OSw0LDEsMCxbWzAsMV1dXSxbNSw5LDQsMSwwLFtbMCwxXV1dLFs2LDksNCwxLDAsW1swLDFdXV0sWzcsOSw0LDEsMCxbWzAsMV1dXSxbOCw5LDQsMSwwLFtb"
    "MCwxXV1dLFs5LDksNCwxLDAsW1swLDFdXV0sWzEwLDksNCwxLDAsW1swLDFdXV0sWzExLDksNCwxLDAsW1swLDFdXV0sWzYsMTAsNCwxLDAsW1swLDFdXV0s"
    "WzcsMTAsNCwxLDAsW1swLDFdXV0sWzgsMTAsNCwxLDAsW1swLDFdXV0sWzksMTAsNCwxLDAsW1swLDFdXV0sWzUsMTEsNCwyLDAsW1swLDFdXV0sWzYsMTEs"
    "NCwyLDAsW1swLDFdXV0sWzcsMTEsNCwyLDAsW1swLDFdXV0sWzgsMTEsNCwyLDAsW1swLDFdXV0sWzksMTEsNCwyLDAsW1swLDFdXV0sWzEwLDExLDQsMiww"
    "LFtbMCwxXV1dLFs1LDEyLDQsMiwwLFtbMCwxXV1dLFs2LDEyLDQsMiwwLFtbMCwxXV1dLFs3LDEyLDQsMiwwLFtbMCwxXV1dLFs4LDEyLDQsMiwwLFtbMCwx"
    "XV1dLFs5LDEyLDQsMiwwLFtbMCwxXV1dLFsxMCwxMiw0LDIsMCxbWzAsMV1dXSxbNCwxMyw0LDMsMixbWzIsMV1dXSxbNSwxMyw0LDMsMixbWzIsMV1dXSxb"
    "MTAsMTMsNCw0LDYsW1s2LDFdXV0sWzExLDEzLDQsNCw2LFtbNiwxXV1dLFs0LDE0LDQsMywyLFtbMiwxXV1dLFs1LDE0LDQsMywyLFtbMiwxXV1dLFsxMCwx"
    "NCw0LDQsNixbWzYsMV1dXSxbMTEsMTQsNCw0LDYsW1s2LDFdXV0sWzQsMTUsNCwzLDIsW1syLDFdXV0sWzUsMTUsNCwzLDIsW1syLDFdXV0sWzEwLDE1LDQs"
    "NCw2LFtbNiwxXV1dLFsxMSwxNSw0LDQsNixbWzYsMV1dXSxbNCwxNiw0LDMsMixbWzIsMV1dXSxbNSwxNiw0LDMsMixbWzIsMV1dXSxbMTAsMTYsNCw0LDYs"
    "W1s2LDFdXV0sWzExLDE2LDQsNCw2LFtbNiwxXV1dLFs0LDE3LDQsMywzLFtbMywxXV1dLFs1LDE3LDQsMywzLFtbMywxXV1dLFsxMCwxNyw0LDQsNyxbWzcs"
    "MV1dXSxbMTEsMTcsNCw0LDcsW1s3LDFdXV0sWzQsMTgsNCwzLDMsW1szLDFdXV0sWzUsMTgsNCwzLDMsW1szLDFdXV0sWzEwLDE4LDQsNCw3LFtbNywxXV1d"
    "LFsxMSwxOCw0LDQsNyxbWzcsMV1dXSxbNCwxOSw0LDMsMyxbWzMsMV1dXSxbNSwxOSw0LDMsMyxbWzMsMV1dXSxbMTAsMTksNCw0LDcsW1s3LDFdXV0sWzEx"
    "LDE5LDQsNCw3LFtbNywxXV1dLFs0LDIwLDQsMywzLFtbMywxXV1dLFs1LDIwLDQsMywzLFtbMywxXV1dLFsxMCwyMCw0LDQsNyxbWzcsMV1dXSxbMTEsMjAs"
    "NCw0LDcsW1s3LDFdXV0sWzQsMjEsNCwzLDMsW1szLDFdXV0sWzUsMjEsNCwzLDMsW1szLDFdXV0sWzEwLDIxLDQsNCw3LFtbNywxXV1dLFsxMSwyMSw0LDQs"
    "NyxbWzcsMV1dXSxbNCwyMiw0LDMsMyxbWzMsMV1dXSxbNSwyMiw0LDMsMyxbWzMsMV1dXSxbMTAsMjIsNCw0LDcsW1s3LDFdXV0sWzExLDIyLDQsNCw3LFtb"
    "NywxXV1dLFs0LDIzLDQsNSw0LFtbNCwxXV1dLFs1LDIzLDQsNSw0LFtbNCwxXV1dLFsxMCwyMyw0LDUsOCxbWzgsMV1dXSxbMTEsMjMsNCw1LDgsW1s4LDFd"
    "XV0sWzYsMSw1LDAsMCxbWzAsMV1dXSxbNywxLDUsMCwwLFtbMCwxXV1dLFs4LDEsNSwwLDAsW1swLDFdXV0sWzksMSw1LDAsMCxbWzAsMV1dXSxbNiwyLDUs"
    "MCwwLFtbMCwxXV1dLFs3LDIsNSwwLDAsW1swLDFdXV0sWzgsMiw1LDAsMCxbWzAsMV1dXSxbOSwyLDUsMCwwLFtbMCwxXV1dLFs2LDMsNSwwLDAsW1swLDFd"
    "XV0sWzcsMyw1LDAsMCxbWzAsMV1dXSxbOCwzLDUsMCwwLFtbMCwxXV1dLFs5LDMsNSwwLDAsW1swLDFdXV0sWzYsNCw1LDAsMCxbWzAsMV1dXSxbNyw0LDUs"
    "MCwwLFtbMCwxXV1dLFs4LDQsNSwwLDAsW1swLDFdXV0sWzksNCw1LDAsMCxbWzAsMV1dXSxbNiw1LDUsMSwwLFtbMCwxXV1dLFs3LDUsNSwxLDAsW1swLDFd"
    "XV0sWzgsNSw1LDEsMCxbWzAsMV1dXSxbOSw1LDUsMSwwLFtbMCwxXV1dLFs2LDYsNSwxLDAsW1swLDFdXV0sWzcsNiw1LDEsMCxbWzAsMV1dXSxbOCw2LDUs"
    "MSwwLFtbMCwxXV1dLFs5LDYsNSwxLDAsW1swLDFdXV0sWzYsNyw1LDEsMCxbWzAsMV1dXSxbNyw3LDUsMSwwLFtbMCwxXV1dLFs4LDcsNSwxLDAsW1swLDFd"
    "XV0sWzksNyw1LDEsMCxbWzAsMV1dXSxbNiw4LDUsMSwwLFtbMCwxXV1dLFs3LDgsNSwxLDAsW1swLDFdXV0sWzgsOCw1LDEsMCxbWzAsMV1dXSxbOSw4LDUs"
    "MSwwLFtbMCwxXV1dLFs2LDksNSwxLDAsW1swLDFdXV0sWzcsOSw1LDEsMCxbWzAsMV1dXSxbOCw5LDUsMSwwLFtbMCwxXV1dLFs5LDksNSwxLDAsW1swLDFd"
    "XV0sWzYsMTAsNSwxLDAsW1swLDFdXV0sWzcsMTAsNSwxLDAsW1swLDFdXV0sWzgsMTAsNSwxLDAsW1swLDFdXV0sWzksMTAsNSwxLDAsW1swLDFdXV0sWzQs"
    "MjMsNSw1LDQsW1s0LDFdXV0sWzUsMjMsNSw1LDQsW1s0LDFdXV0sWzEwLDIzLDUsNSw4LFtbOCwxXV1dLFsxMSwyMyw1LDUsOCxbWzgsMV1dXSxbNCwyMyw2"
    "LDUsNCxbWzQsMV1dXSxbNSwyMyw2LDUsNCxbWzQsMV1dXSxbMTAsMjMsNiw1LDgsW1s4LDFdXV0sWzExLDIzLDYsNSw4LFtbOCwxXV1dXX0="
)
DATA = json.loads(base64.b64decode(PAYLOAD).decode("utf-8"))
SOURCE_ID = str(DATA.get("sourceId") or "pixelbug")
HEIGHT = float(DATA.get("dimensions", [1, 1, 1])[1])

def clean_mode():
    active = bpy.context.view_layer.objects.active
    if active and active.mode != "OBJECT":
        try:
            bpy.ops.object.mode_set(mode="OBJECT")
        except RuntimeError:
            pass
    bpy.ops.object.select_all(action="DESELECT")

def remove_previous():
    for collection in list(bpy.data.collections):
        if str(collection.get("pixel_bug_source_id", "")) != SOURCE_ID:
            continue
        for obj in list(collection.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.collections.remove(collection)
    for datablocks in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials):
        for block in list(datablocks):
            if str(block.get("pixel_bug_source_id", "")) == SOURCE_ID and block.users == 0:
                datablocks.remove(block)

def linear_channel(value):
    value = max(0.0, min(float(value), 1.0))
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4

def color_value(value, alpha=1.0):
    clean = str(value or "#ffffff").strip().lstrip("#")
    if len(clean) != 6:
        clean = "ffffff"
    try:
        channels = [int(clean[index:index + 2], 16) / 255.0 for index in (0, 2, 4)]
    except ValueError:
        channels = [1.0, 1.0, 1.0]
    return tuple(linear_channel(channel) for channel in channels) + (float(alpha),)

def set_socket(shader, names, value):
    if not shader:
        return
    for name in names:
        socket = shader.inputs.get(name)
        if socket:
            socket.default_value = value
            return

def create_material(item):
    name, hex_color, kind = item
    alpha = 0.46 if kind == "glass" else 1.0
    rgba = color_value(hex_color, alpha)
    material = bpy.data.materials.new(name=str(name)[:63])
    material["pixel_bug_source_id"] = SOURCE_ID
    material["pixel_bug_color"] = str(hex_color)
    material["pixel_bug_material"] = str(kind)
    material.diffuse_color = rgba
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    set_socket(shader, ("Base Color",), rgba)
    set_socket(shader, ("Metallic",), 0.85 if kind == "metal" else 0.0)
    set_socket(shader, ("Roughness",), 0.24 if kind == "metal" else 0.12 if kind == "glass" else 0.82)
    set_socket(shader, ("Alpha",), alpha)
    if kind in {"glow", "unlit"}:
        set_socket(shader, ("Emission Color", "Emission"), rgba)
        set_socket(shader, ("Emission Strength",), 2.0 if kind == "glow" else 1.0)
    if kind == "glass":
        if hasattr(material, "surface_render_method"):
            material.surface_render_method = "DITHERED"
        elif hasattr(material, "blend_method"):
            material.blend_method = "BLEND"
        if hasattr(material, "use_transparency_overlap"):
            material.use_transparency_overlap = False
    return material

def blender_point(point):
    return (float(point[0]), -float(point[2]), HEIGHT - float(point[1]))

def shared_weights(value):
    return bool(value) and isinstance(value[0], list) and len(value[0]) == 2 and isinstance(value[0][0], (int, float))

def build_mesh(collection, materials):
    vertices = []
    faces = []
    face_materials = []
    weight_buckets = {}
    cubes = DATA.get("cubes", [])
    occupancy = {(int(cube[0]), int(cube[1]), int(cube[2])): int(cube[4]) for cube in cubes}
    face_data = (
        ((0, 1, 0), (2, 6, 7, 3)),
        ((0, -1, 0), (4, 5, 1, 0)),
        ((0, 0, 1), (7, 6, 5, 4)),
        ((0, 0, -1), (1, 2, 3, 0)),
        ((1, 0, 0), (5, 6, 2, 1)),
        ((-1, 0, 0), (3, 7, 4, 0)),
    )
    exposed_only = DATA.get("geometry") == "surface"
    rigid = DATA.get("deformation") == "rigid"
    for cube in cubes:
        x, y, z, material_index, bone_index, weights = cube
        visible_faces = []
        for direction, corners in face_data:
            neighbor = occupancy.get((int(x + direction[0]), int(y + direction[1]), int(z + direction[2])))
            if not exposed_only or neighbor is None or rigid and neighbor != int(bone_index):
                visible_faces.append(corners)
        if not visible_faces:
            continue
        points = (
            (x, y, z),
            (x + 1, y, z),
            (x + 1, y + 1, z),
            (x, y + 1, z),
            (x, y, z + 1),
            (x + 1, y, z + 1),
            (x + 1, y + 1, z + 1),
            (x, y + 1, z + 1),
        )
        start = len(vertices)
        vertices.extend(blender_point(point) for point in points)
        weight_sets = [weights] * 8 if shared_weights(weights) else weights
        for corner_index, assignments in enumerate(weight_sets):
            vertex_index = start + corner_index
            for assignment in assignments:
                group_index = int(assignment[0])
                weight = round(float(assignment[1]), 8)
                weight_buckets.setdefault(group_index, {}).setdefault(weight, []).append(vertex_index)
        for corners in visible_faces:
            faces.append(tuple(start + corner for corner in corners))
            face_materials.append(int(material_index))
    mesh = bpy.data.meshes.new("Pixel Bug Voxel Mesh")
    mesh["pixel_bug_source_id"] = SOURCE_ID
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("Pixel Bug Voxel Model", mesh)
    obj["pixel_bug_source_id"] = SOURCE_ID
    obj["pixel_bug_geometry"] = str(DATA.get("geometry") or "surface")
    obj["pixel_bug_deformation"] = str(DATA.get("deformation") or "smooth")
    collection.objects.link(obj)
    for material in materials:
        mesh.materials.append(material)
    for polygon, material_index in zip(mesh.polygons, face_materials):
        polygon.material_index = material_index
        polygon.use_smooth = False
    return obj, weight_buckets

def build_armature(collection):
    armature_data = bpy.data.armatures.new(str(DATA.get("name") or "Pixel Bug Armature")[:63])
    armature_data["pixel_bug_source_id"] = SOURCE_ID
    armature = bpy.data.objects.new(str(DATA.get("name") or "Pixel Bug Armature")[:63], armature_data)
    armature["pixel_bug_source_id"] = SOURCE_ID
    collection.objects.link(armature)
    armature.show_in_front = True
    armature_data.display_type = "OCTAHEDRAL"
    bpy.context.view_layer.objects.active = armature
    armature.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    created = {}
    bones = DATA.get("bones", [])
    for item in bones:
        bone = armature_data.edit_bones.new(str(item.get("name") or "Bone")[:63])
        bone.head = tuple(float(value) for value in item.get("headBlender", [0, 0, 0])[:3])
        bone.tail = tuple(float(value) for value in item.get("tailBlender", [0, 0, 1])[:3])
        if (bone.tail - bone.head).length < 0.0001:
            bone.tail.z += 0.1
        bone.roll = math.radians(float(item.get("rollDegrees", 0.0)))
        if item.get("limitZ"):
            bone.align_roll(Vector(item["limitZ"]))
        bone.use_deform = bool(item.get("deform", True))
        created[str(item.get("id") or bone.name)] = bone
    for item in bones:
        bone = created.get(str(item.get("id") or ""))
        parent = created.get(str(item.get("parentBoneId") or ""))
        if not bone or not parent:
            continue
        bone.parent = parent
        connected = bool(item.get("connected", False)) and (bone.head - parent.tail).length <= 0.0001
        bone.use_connect = connected
        if connected:
            bone.head = parent.tail
    # Target controls
    for chain in DATA.get("ikChains", []):
        end = created.get(chain["endBoneId"])
        upper = created.get(chain["upperBoneId"])
        if not end or not upper or end.parent != upper:
            continue
        size = max(0.2, min(upper.length, end.length) * 0.4)
        target = armature_data.edit_bones.new(end.name + " IK")
        target.head = Vector(chain["target"])
        foot = created.get(chain.get("footBoneId"))
        if foot and foot.parent == end:
            target.tail = target.head + (foot.tail - foot.head)
            target.roll = foot.roll
        else:
            target.tail = target.head + Vector((0, 0, size))
        target.use_deform = False
        pole = armature_data.edit_bones.new(end.name + " Pole")
        pole.head = Vector(chain["pole"])
        pole.tail = pole.head + Vector((0, 0, size))
        pole.use_deform = False
        chain["targetName"] = target.name
        chain["poleName"] = pole.name
    bpy.ops.object.mode_set(mode="OBJECT")
    for item in bones:
        data_bone = armature_data.bones.get(str(item.get("name") or "Bone")[:63])
        if data_bone:
            data_bone["pixel_bug_bone_id"] = str(item.get("id") or "")
            data_bone["pixel_bug_part_id"] = str(item.get("partId") or "")
            data_bone.use_deform = bool(item.get("deform", True))
    return armature

# Pose restoration
def restore_pose(armature):
    skin = {item["id"]: item["matrix"] for item in DATA.get("poseSkin", [])}
    if not skin:
        return
    convert = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, -1, 0, HEIGHT), (0, 0, 0, 1)))
    inverse = convert.inverted()
    bones = sorted(armature.pose.bones, key=lambda bone: len(bone.parent_recursive))
    for bone in bones:
        values = skin.get(bone.bone.get("pixel_bug_bone_id"))
        if not values or len(values) != 16:
            continue
        transform = Matrix(tuple(tuple(values[c * 4 + r] for c in range(4)) for r in range(4)))
        if any(item.get("id") == bone.bone.get("pixel_bug_bone_id") and item.get("rotationLimits") for item in DATA.get("bones", [])):
            bone.rotation_mode = "XYZ"
        bone.matrix = convert @ transform @ inverse @ bone.bone.matrix_local
        bpy.context.view_layer.update()

# Pole calibration
def calibrate_pole(armature, upper, lower, constraint, target, pole):
    bpy.context.view_layer.update()
    origin = upper.head.copy()
    direction = target.head - origin
    if direction.length < 0.0001:
        direction = upper.tail - origin
    if direction.length < 0.0001:
        return
    direction.normalize()
    first, second = (upper.tail - upper.head).length, (lower.tail - lower.head).length
    reach = (abs(first - second) + first + second) * 0.5
    previous = target.location.copy()
    probe = origin + direction * reach
    target.location = target.bone.matrix_local.to_3x3().inverted() @ (probe - target.bone.head_local)
    bpy.context.view_layer.update()
    axis = (target.head - upper.head).normalized()
    toward = pole.head - upper.head
    desired = toward - axis * toward.dot(axis)
    if desired.length < 0.0001:
        target.location = previous
        bpy.context.view_layer.update()
        return
    desired.normalize()
    def evaluate(angle):
        constraint.pole_angle = angle
        bpy.context.view_layer.update()
        delta = upper.tail - upper.head
        bend = delta - axis * delta.dot(axis)
        if bend.length < 0.0001:
            return -2, 0
        bend.normalize()
        return bend.dot(desired), math.atan2(axis.dot(bend.cross(desired)), bend.dot(desired))
    angles = [0, math.pi / 2, -math.pi / 2, math.pi]
    scored = [(evaluate(angle)[0], angle) for angle in angles]
    _, best = max(scored)
    _, difference = evaluate(best)
    for candidate in (best + difference, best - difference):
        angle = math.atan2(math.sin(candidate), math.cos(candidate))
        scored.append((evaluate(angle)[0], angle))
    constraint.pole_angle = max(scored)[1]
    target.location = previous
    bpy.context.view_layer.update()

# Live constraints
def drive_influence(constraint, armature, lower, inverse=False):
    driver = constraint.driver_add("influence").driver
    driver.type = "SCRIPTED"
    variable = driver.variables.new()
    variable.name = "mode"
    variable.type = "SINGLE_PROP"
    variable.targets[0].id = armature
    variable.targets[0].data_path = lower.path_from_id() + '["IK"]'
    driver.expression = "1.0-mode" if inverse else "mode"

def build_ik(armature):
    pose = armature.pose.bones
    by_id = {bone.bone.get("pixel_bug_bone_id"): bone for bone in pose if bone.bone.get("pixel_bug_bone_id")}
    for chain in DATA.get("ikChains", []):
        upper = by_id.get(chain["upperBoneId"])
        lower = by_id.get(chain["endBoneId"])
        target = pose.get(chain.get("targetName", ""))
        pole = pose.get(chain.get("poleName", ""))
        if not upper or not lower or not target or not pole:
            continue
        upper.ik_stretch = 0
        lower.ik_stretch = 0
        constraint = lower.constraints.new("IK")
        constraint.name = "Pixel Bug Limb IK"
        constraint.target = armature
        constraint.subtarget = target.name
        constraint.pole_target = armature
        constraint.pole_subtarget = pole.name
        constraint.chain_count = 2
        constraint.use_tail = True
        constraint.use_stretch = False
        constraint.iterations = 128
        calibrate_pole(armature, upper, lower, constraint, target, pole)
        lower["IK"] = 1.0 if chain.get("enabled", True) else 0.0
        lower.id_properties_ui("IK").update(min=0.0, max=1.0, description="0 = FK, 1 = IK")
        constraint.influence = lower["IK"]
        drive_influence(constraint, armature, lower)
        if DATA.get("deformation") == "smooth":
            upper.bone.bbone_segments = 4
            lower.bone.bbone_segments = 4
            upper.bone.bbone_handle_type_start = "ABSOLUTE"
            upper.bone.bbone_handle_type_end = "TANGENT"
            upper.bone.bbone_custom_handle_end = lower.bone
            lower.bone.bbone_handle_type_start = "TANGENT"
            lower.bone.bbone_custom_handle_start = upper.bone
            lower.bone.bbone_handle_type_end = "ABSOLUTE"
        foot = by_id.get(chain.get("footBoneId"))
        if foot and foot.parent == lower:
            orientation = foot.constraints.new("COPY_ROTATION")
            orientation.name = "Pixel Bug Foot Orientation"
            orientation.target = armature
            orientation.subtarget = target.name
            orientation.target_space = "POSE"
            orientation.owner_space = "POSE"
            orientation.influence = lower["IK"]
            drive_influence(orientation, armature, lower)
        for control in (target, pole):
            control.bone.use_deform = False
            control.bone["pixel_bug_ik_control"] = True
            if hasattr(control.bone, "color"):
                control.bone.color.palette = "THEME04" if control == target else "THEME03"
    bpy.context.view_layer.update()

# Joint limits
def build_limits(armature):
    by_id = {bone.bone.get("pixel_bug_bone_id"): bone for bone in armature.pose.bones}
    limb_modes = {}
    for chain in DATA.get("ikChains", []):
        lower = by_id.get(chain["endBoneId"])
        if lower and "IK" in lower:
            limb_modes[chain["upperBoneId"]] = lower
            limb_modes[chain["endBoneId"]] = lower
    for item in DATA.get("bones", []):
        ranges = item.get("rotationLimits")
        bone = by_id.get(item["id"])
        if not ranges or not bone:
            continue
        bone.rotation_mode = "XYZ"
        constraint = bone.constraints.new("LIMIT_ROTATION")
        constraint.name = "Pixel Bug Joint Limits"
        constraint.owner_space = "LOCAL"
        constraint.use_transform_limit = True
        for axis, bounds in ranges.items():
            minimum = math.radians(bounds["min"])
            maximum = math.radians(bounds["max"])
            setattr(constraint, "use_limit_" + axis, True)
            setattr(constraint, "min_" + axis, minimum)
            setattr(constraint, "max_" + axis, maximum)
            setattr(bone, "use_ik_limit_" + axis, True)
            setattr(bone, "ik_min_" + axis, minimum)
            setattr(bone, "ik_max_" + axis, maximum)
            if abs(maximum-minimum) < 1e-8 and abs(minimum) < 1e-8:
                setattr(bone, "lock_ik_" + axis, True)
        lower = limb_modes.get(item["id"])
        if lower:
            constraint.influence = 1.0 - lower["IK"]
            drive_influence(constraint, armature, lower, True)
    bpy.context.view_layer.update()

def bind_mesh(mesh_obj, armature, weight_buckets):
    groups = []
    for item in DATA.get("bones", []):
        groups.append(mesh_obj.vertex_groups.new(name=str(item.get("name") or "Bone")[:63]))
    for group_index, buckets in weight_buckets.items():
        if group_index < 0 or group_index >= len(groups):
            continue
        group = groups[group_index]
        for weight, indices in buckets.items():
            if indices and weight > 0:
                group.add(indices, float(weight), "REPLACE")
    modifier = mesh_obj.modifiers.new("Pixel Bug Armature", "ARMATURE")
    modifier.object = armature
    modifier.use_vertex_groups = True
    mesh_obj.parent = armature

def finish_import(mesh_obj, armature):
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    armature.select_set(True)
    bpy.context.view_layer.objects.active = armature
    bpy.context.scene.frame_set(1)
    print(f"Pixel Bug imported {len(mesh_obj.data.vertices)} vertices, {len(mesh_obj.data.polygons)} faces, and {len(armature.data.bones)} bones.")

clean_mode()
remove_previous()
collection = bpy.data.collections.new(str(DATA.get("name") or "Pixel Bug Rig")[:63])
collection["pixel_bug_source_id"] = SOURCE_ID
bpy.context.scene.collection.children.link(collection)
materials = [create_material(item) for item in DATA.get("materials", [])]
armature = build_armature(collection)
restore_pose(armature)
build_ik(armature)
build_limits(armature)
mesh_obj, weight_buckets = build_mesh(collection, materials)
bind_mesh(mesh_obj, armature, weight_buckets)
finish_import(mesh_obj, armature)
