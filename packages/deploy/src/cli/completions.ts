/** Static shell completion; each script selects flags for the current command. */
import { COMMANDS, FLAGS, flagsFor, type Command } from "./flags.ts";

export const COMPLETION_SHELLS = ["bash", "zsh", "fish"] as const;
export type CompletionShell = (typeof COMPLETION_SHELLS)[number];

const VALUE_FLAGS = FLAGS.filter(flag => flag.value !== undefined).map(flag => flag.name);

function flagWords(command: Command): string {
	return flagsFor(command)
		.map(flag => (flag.alias === undefined ? flag.name : `${flag.name} ${flag.alias}`))
		.join(" ");
}

const SHELL_HELPERS = [
	"_vkma_deploy_command() {",
	"  local arg skip=0",
	'  for arg in "$@"; do',
	'    if [[ "$skip" == 1 ]]; then [[ "$arg" == "=" ]] || skip=0; continue; fi',
	'    case "$arg" in',
	`      ${VALUE_FLAGS.join("|")}) skip=1 ;;`,
	"      -*) ;;",
	`      ${COMMANDS.join("|")}) printf '%s' "$arg"; return ;;`,
	"      *) return ;;",
	"    esac",
	"  done",
	"}",
	"_vkma_deploy_flags() {",
	'  case "${1:-deploy}" in',
	...COMMANDS.map(command => `    ${command}) printf '%s' '${flagWords(command)}' ;;`),
	"  esac",
	"}",
];

export function completionScript(shell: string): string {
	switch (shell) {
		case "bash":
			return [
				"# vkma-deploy bash completion",
				...SHELL_HELPERS,
				"_vkma_deploy_completions() {",
				"  local command offered",
				'  command=$(_vkma_deploy_command "${COMP_WORDS[@]:1:COMP_CWORD-1}")',
				'  offered=$(_vkma_deploy_flags "$command")',
				`  if [[ -z "$command" ]]; then offered="${COMMANDS.join(" ")} $offered"; fi`,
				`  if [[ "$command" == completions && "$2" != -* ]]; then offered="${COMPLETION_SHELLS.join(" ")}"; fi`,
				'  COMPREPLY=( $(compgen -W "$offered" -- "$2") )',
				"}",
				"complete -F _vkma_deploy_completions vkma-deploy",
				"",
			].join("\n");
		case "zsh":
			return [
				"#compdef vkma-deploy",
				...SHELL_HELPERS,
				"_vkma_deploy() {",
				"  local command offered i",
				"  local -a before",
				'  for (( i=2; i<CURRENT; i++ )); do before+=( "${words[i]}" ); done',
				'  command=$(_vkma_deploy_command "${before[@]}")',
				'  offered=$(_vkma_deploy_flags "$command")',
				`  if [[ -z "$command" ]]; then offered="${COMMANDS.join(" ")} $offered"; fi`,
				`  if [[ "$command" == completions && "\${words[CURRENT]}" != -* ]]; then offered="${COMPLETION_SHELLS.join(" ")}"; fi`,
				"  compadd -- ${=offered}",
				"}",
				'_vkma_deploy "$@"',
				"",
			].join("\n");
		case "fish":
			return [
				"# vkma-deploy fish completion",
				"function __vkma_deploy_command",
				"    set -l tokens (commandline -opc)",
				"    set -e tokens[1]",
				"    set -l skip 0",
				"    for arg in $tokens",
				"        if test $skip -eq 1",
				"            set skip 0",
				"            continue",
				"        end",
				"        switch $arg",
				`            case ${VALUE_FLAGS.join(" ")}`,
				"                set skip 1",
				"            case '-*'",
				`            case ${COMMANDS.join(" ")}`,
				'                printf "%s" "$arg"',
				"                return",
				"            case '*'",
				"                return",
				"        end",
				"    end",
				"end",
				"function __vkma_deploy_is",
				"    set -l command (__vkma_deploy_command)",
				'    if test -z "$command"; set command deploy; end',
				'    contains -- "$command" $argv',
				"end",
				"function __vkma_deploy_no_command",
				"    set -l command (__vkma_deploy_command)",
				'    test -z "$command"',
				"end",
				...COMMANDS.map(
					command =>
						`complete -c vkma-deploy -n '__vkma_deploy_no_command' -a '${command}'`,
				),
				`complete -c vkma-deploy -n '__vkma_deploy_is completions' -a '${COMPLETION_SHELLS.join(" ")}'`,
				...FLAGS.map(
					flag =>
						`complete -c vkma-deploy -n '__vkma_deploy_is ${flag.commands.join(" ")}' -l ${flag.name.slice(2)}${flag.alias === undefined ? "" : ` -s ${flag.alias.slice(1)}`}${flag.value === undefined ? "" : " -r"}`,
				),
				"",
			].join("\n");
		default:
			throw new Error(
				`Unsupported shell "${shell}" — expected one of: ${COMPLETION_SHELLS.join(", ")}`,
			);
	}
}
