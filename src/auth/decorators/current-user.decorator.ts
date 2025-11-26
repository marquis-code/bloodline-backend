import { createParamDecorator, type ExecutionContext } from "@nestjs/common"
import { GqlExecutionContext } from "@nestjs/graphql"

export const CurrentUser = createParamDecorator((data: unknown, context: ExecutionContext) => {
  const gqlContext = GqlExecutionContext.create(context)
  const graphqlContext = gqlContext.getContext()

  if (graphqlContext?.req?.user) {
    return graphqlContext.req.user
  }

  const request = context.switchToHttp().getRequest()
  return request.user
})
